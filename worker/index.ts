// Notebooks' Worker: GitHub sign-in, route rules, GraphQL, downloads, the MCP server and the poller.
// The pages themselves are static files built by SvelteKit (wrangler.jsonc).
import { OAuthProvider } from "@cloudflare/workers-oauth-provider"
import { createYoga } from "graphql-yoga"
import { allowed, auth, currentUser, redirect } from "./auth"
import { authorize } from "./consent"
import type { Env } from "./env"
import { download } from "./files"
import { handleMcp, type Props } from "./mcp"
import { sync } from "./run"
import { schema, type Ctx } from "./schema"
import { limited, secure } from "./security"

const yoga = createYoga<Ctx>({ schema, graphiql: false, landingPage: false, cors: false, batching: false })

/** Pages that need a signed-in user. */
const APP = /^\/(tasks|settings)(\/|$)/

export async function site(req: Request, env: Env) {
  const url = new URL(req.url)
  const path = url.pathname
  if (path.startsWith("/auth/")) return auth(req, url, env)
  if (path === "/authorize") return authorize(req, url, env)
  if (path === "/") {
    // The homepage is for signed-out visitors only. It is never cached, so Back can't bring it back.
    if (await currentUser(req, env)) return redirect("/tasks")
    const page = await env.ASSETS.fetch(req)
    const res = new Response(page.body, page)
    res.headers.set("Cache-Control", "no-store")
    return res
  }
  if (path === "/settings") return redirect("/settings/platforms")
  if (APP.test(path)) {
    if (!(await currentUser(req, env))) return redirect(`/auth/login?next=${encodeURIComponent(path + url.search)}`)
    // Every app page is the same shell; it draws itself from the address.
    const page = await env.ASSETS.fetch(new Request(new URL("/app", url), { headers: req.headers }))
    const res = new Response(page.body, { status: 200, headers: page.headers })
    res.headers.set("Cache-Control", "no-store")
    return res
  }
  if (path.startsWith("/files/")) {
    const user = await currentUser(req, env)
    return user ? download(url, env, user) : new Response("Sign in first.", { status: 401 })
  }
  if (path !== "/graphql") return env.ASSETS.fetch(req)
  // Same-origin JSON only, so another site cannot post with the visitor's cookie.
  const origin = req.headers.get("Origin")
  if (req.method !== "POST" || !req.headers.get("Content-Type")?.startsWith("application/json") || (origin && origin !== url.origin)) return new Response("Forbidden", { status: 403 })
  // Room for the largest task, and not much more.
  if (Number(req.headers.get("Content-Length") ?? 0) > 500_000) return new Response("Too large", { status: 413 })
  return yoga.fetch(req, { env, user: await currentUser(req, env) })
}

const provider = (origin: string) =>
  new OAuthProvider<Env>({
    apiRoute: "/mcp",
    apiHandler: {
      async fetch(req: Request, env: Env, ctx: { props?: unknown }) {
        const props = ctx.props as Props
        // Removing an ID from the list ends its tools' access too.
        return allowed(env, props.userId) ? handleMcp(req, env, props) : new Response("Forbidden", { status: 403 })
      },
    },
    defaultHandler: { fetch: (req: Request, env: Env) => site(req, env) },
    authorizeEndpoint: "/authorize",
    tokenEndpoint: "/oauth/token",
    clientRegistrationEndpoint: "/oauth/register",
    scopesSupported: ["tasks"],
    resourceMetadata: { resource: `${origin}/mcp`, authorization_servers: [origin] },
    requiredScopes: ["tasks"],
  })

type ExecutionCtx = Parameters<ReturnType<typeof provider>["fetch"]>[2]

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionCtx) {
    const url = new URL(req.url)
    // Anyone may register an MCP client, so each address gets only so many tries.
    const over = url.pathname === "/oauth/register" && req.method === "POST" ? await limited(env.AUTH_LIMIT, req) : null
    return secure(over ?? (await provider(url.origin).fetch(req, env, ctx)))
  },
  // Every minute (wrangler.jsonc): follow unfinished tasks while nobody is looking.
  scheduled: (_: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) => ctx.waitUntil(sync(env)),
}
