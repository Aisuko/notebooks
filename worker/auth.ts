// GitHub sign-in. The session cookie is `id.login.expiry.signature`: signed, so it needs no server storage.
import type { Env, User } from "./env"
import { seed } from "./seed"

const DAY = 86400
const enc = new TextEncoder()
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))
const hmac = (secret: string) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"])
export const getCookie = (req: Request, name: string) => new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(req.headers.get("Cookie") ?? "")?.[1]
const cookie = (name: string, value: string, maxAge: number, path = "/") => `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`

export function redirect(to: string, ...cookies: string[]) {
  const headers = new Headers({ Location: to, "Cache-Control": "no-store" })
  cookies.forEach((c) => headers.append("Set-Cookie", c))
  return new Response(null, { status: 302, headers })
}

export async function makeSession(secret: string, u: User, now = Date.now()) {
  const v = `${u.id}.${u.login}.${Math.floor(now / 1000) + 30 * DAY}`
  return `${v}.${b64(await crypto.subtle.sign("HMAC", await hmac(secret), enc.encode(v)))}`
}
export async function readSession(secret: string, value: string | undefined, now = Date.now()): Promise<User | null> {
  const [id, login, exp, sig] = value?.split(".") ?? []
  if (!sig || +exp < now / 1000) return null
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmac(secret), unb64(sig), enc.encode(`${id}.${login}.${exp}`))
    return ok ? { id: +id, login } : null
  } catch {
    return null
  }
}

/** Guest sign-in is for local dev, and previews that have no GitHub OAuth App of their own. */
export const guests = (env: Env) => !!env.PREVIEW && !env.GITHUB_CLIENT_ID

/** Whether this account may use Notebooks. Guests have negative IDs. */
export const allowed = (env: Env, id: number) =>
  id < 0 ? guests(env) : (env.ALLOWED_GITHUB_IDS ?? "").split(",").some((s) => s.trim() === String(id))

/** Guest sessions have nothing to protect. */
export const secretOf = (env: Env) => env.SESSION_SECRET || (guests(env) ? "preview-guests-only" : "")

/** The signed-in user. The list is checked on every request, so removing an ID ends its sessions. */
export async function currentUser(req: Request, env: Env) {
  const secret = secretOf(env)
  const user = secret ? await readSession(secret, getCookie(req, "c")) : null
  return user && allowed(env, user.id) ? user : null
}

/** Only a path on this site, never another host. */
export const safeNext = (next: string | null | undefined) => (next && /^\/(?![/\\])[\w\-./?=&%+~:@!$'()*,;]*$/.test(next) ? next : "/tasks")

async function signIn(env: Env, u: User & { name: string | null; avatar: string | null }, next: string, ...cookies: string[]) {
  await env.DB.prepare("INSERT INTO users (id, login, name, avatar) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (id) DO UPDATE SET login = ?2, name = ?3, avatar = ?4")
    .bind(u.id, u.login, u.name, u.avatar)
    .run()
  if (env.SAMPLE_ONLY) await seed(env.DB, u.id)
  return redirect(next, cookie("c", await makeSession(secretOf(env), u), 30 * DAY), ...cookies)
}

export async function auth(req: Request, url: URL, env: Env) {
  if (url.pathname === "/auth/logout") {
    if (req.method !== "POST" || (req.headers.get("Origin") ?? url.origin) !== url.origin) return new Response("Method not allowed", { status: 405 })
    return redirect("/", cookie("c", "", 0))
  }
  const next = safeNext(url.searchParams.get("next"))
  if (guests(env) && url.pathname === "/auth/login") {
    if (await currentUser(req, env)) return redirect(next)
    const id = -1 - crypto.getRandomValues(new Uint32Array(1))[0]
    const res = await signIn(env, { id, login: "guest", name: "Preview guest", avatar: null }, next)
    if (!env.SAMPLE_ONLY) await seed(env.DB, id)
    return res
  }
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !env.SESSION_SECRET) return new Response("GitHub sign-in is not set up yet.", { status: 503 })
  if (url.pathname === "/auth/login") {
    if (await currentUser(req, env)) return redirect(next)
    const state = crypto.randomUUID()
    const gh = new URL("https://github.com/login/oauth/authorize")
    // No scope: the public profile is all that is read, and there is no repository access.
    gh.search = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: `${url.origin}/auth/callback`, state }).toString()
    return redirect(gh.href, cookie("cs", state, 600, "/auth"), cookie("cn", encodeURIComponent(next), 600, "/auth"))
  }
  if (url.pathname !== "/auth/callback") return new Response("Not found", { status: 404 })
  const fail = () => new Response("Sign-in did not finish. Go back and try again.", { status: 400 })
  const state = getCookie(req, "cs")
  if (!state || state !== url.searchParams.get("state")) return fail()
  const token = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code: url.searchParams.get("code"), redirect_uri: `${url.origin}/auth/callback` }),
  }).then((r) => r.json() as Promise<{ access_token?: string }>)
  if (!token.access_token) return fail()
  // The token is used once, to read the profile, and is never stored.
  const gh = await fetch("https://api.github.com/user", { headers: { Authorization: `Bearer ${token.access_token}`, Accept: "application/vnd.github+json", "User-Agent": "notebooks" } })
  const u = (await gh.json()) as { id?: number; login: string; name: string | null; avatar_url: string }
  if (!gh.ok || !u.id) return fail()
  const clear = [cookie("cs", "", 0, "/auth"), cookie("cn", "", 0, "/auth")]
  // Nothing is stored about an account that is not on the list.
  if (!allowed(env, u.id)) return new Response("This GitHub account not in the invitation list", { status: 403 })
  return signIn(env, { id: u.id, login: u.login, name: u.name, avatar: u.avatar_url }, safeNext(decodeURIComponent(getCookie(req, "cn") ?? "")), ...clear)
}
