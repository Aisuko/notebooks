// The page where a signed-in person lets an AI tool use their Notebooks.
import { allowed, currentUser, redirect } from "./auth"
import type { Env } from "./env"

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** The name a tool's tasks are listed under. It comes from the tool's registration, never from a request. */
export const clientName = (raw: string | undefined) => (raw ?? "").replace(/\s*\(.*\)\s*$/, "").replace(/^claude[- ]code$/i, "Claude Code").trim().slice(0, 40) || "AI tool"

export async function authorize(req: Request, url: URL, env: Env) {
  const user = await currentUser(req, env)
  if (!user) return redirect(`/auth/login?next=${encodeURIComponent(url.pathname + url.search)}`)
  const oauth = env.OAUTH_PROVIDER
  try {
    if (req.method === "GET") {
      const request = await oauth.parseAuthRequest(req)
      const d = await oauth.describeConsent(request)
      const consent = await oauth.beginConsent(request)
      consent.headers.set("Content-Type", "text/html; charset=utf-8")
      return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect ${esc(d.clientName)} - Notebooks</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:28rem;margin:12vh auto;padding:0 1.2rem;color-scheme:light dark}button{font:inherit;font-weight:700;min-height:44px;padding:0 1.4rem;margin-right:.5rem;border-radius:5px;border:1px solid;background:none;color:inherit;cursor:pointer}button[value=approve]{background:#ffd21f;border-color:#ffd21f;color:#16191d}</style>
<h1>Connect ${esc(d.clientName)}?</h1>
<p>It will be able to send tasks and read their results, logs and files, as ${esc(user.login)}. It can't read your platform tokens.</p>
<p>${d.clientDomain ? `Published by <b>${esc(d.clientDomain)}</b>.` : "This tool registered itself, so its name is not verified."} Access goes to <b>${esc(d.redirectHost)}</b>.</p>
${d.redirectIsLoopback ? "<p>That is an app on your computer. Continue only if you just started connecting it.</p>" : ""}
<form method="post"><input type="hidden" name="handle" value="${esc(consent.handle)}"><button name="decision" value="approve">Allow</button><button name="decision" value="deny">Deny</button></form>`, { headers: consent.headers })
    }
    if (req.method !== "POST") return new Response("Method not allowed", { status: 405 })
    const form = await req.formData()
    const handle = String(form.get("handle"))
    if (form.get("decision") !== "approve") {
      const denied = await oauth.denyConsent(req, handle)
      return new Response(null, { status: 302, headers: denied.headers })
    }
    if (!allowed(env, user.id)) return new Response("Forbidden", { status: 403 })
    const approved = await oauth.approveConsent(req, handle)
    const info = await oauth.lookupClient(approved.request.clientId)
    const { redirectTo } = await oauth.completeAuthorization({
      request: approved.request, userId: String(user.id), metadata: {}, scope: approved.request.scope,
      props: { userId: user.id, client: clientName(info?.clientName) },
    })
    approved.headers.set("Location", redirectTo)
    return new Response(null, { status: 302, headers: approved.headers })
  } catch (e) {
    console.error("authorize failed", e instanceof Error ? e.message : "")
    return new Response("This sign-in request is not valid or has expired. Start again from your AI tool.", { status: 400 })
  }
}
