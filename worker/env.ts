import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider"

export type Stmt = {
  bind(...v: unknown[]): Stmt
  run(): Promise<{ meta: { changes: number } }>
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
}
export type DB = { prepare(q: string): Stmt }
export type Env = {
  ASSETS: { fetch(r: Request): Promise<Response> }
  DB: DB
  OAUTH_KV: unknown
  OAUTH_PROVIDER: OAuthHelpers
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  SESSION_SECRET?: string
  /** Cloudflare rate limiter (wrangler.jsonc). Absent in unit tests. */
  AUTH_LIMIT?: import("./security").Limiter
  /** Encrypts platform tokens before they are stored. */
  ENCRYPTION_KEY?: string
  /** Comma-separated numeric GitHub IDs allowed to sign in. Empty or unset: nobody can. */
  ALLOWED_GITHUB_IDS?: string
  /** Set only on PR previews and local dev: guest sign-in and sample tasks. */
  PREVIEW?: string
  /** Set only on PR previews: sample data only, no platform can be connected. */
  SAMPLE_ONLY?: string
}
export type User = { id: number; login: string }
