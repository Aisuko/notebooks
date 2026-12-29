// Security headers for what the Worker answers; static files get the same ones from static/_headers.
// The CSP only reports: the browser console names what it would block, and nothing is blocked.
export const HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy-Report-Only": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'",
}

/** A copy of the response with the headers added; one the route set itself is kept. */
export function secure(res: Response) {
  const out = new Response(res.body, res)
  for (const [name, value] of Object.entries(HEADERS)) if (!out.headers.has(name)) out.headers.set(name, value)
  return out
}

/** Cloudflare's Rate Limiting binding (wrangler.jsonc). Absent in unit tests. */
export type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> }

/** A 429 once this address is over the limit, else null. */
export async function limited(limiter: Limiter | undefined, req: Request) {
  if (!limiter || (await limiter.limit({ key: req.headers.get("CF-Connecting-IP") ?? "unknown" })).success) return null
  return new Response("Too many requests. Wait a minute and try again.", { status: 429, headers: { "Retry-After": "60" } })
}
