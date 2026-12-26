// D1 over an in-memory SQLite, with the real migrations.
import { readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"
import type { DB, Env, Stmt } from "../../worker/env"

export function database(): DB {
  const db = new DatabaseSync(":memory:")
  db.exec(readFileSync(new URL("../../migrations/0001_init.sql", import.meta.url), "utf8"))
  const stmt = (q: string, args: SQLInputValue[]): Stmt => {
    const params = () => {
      // D1 numbers its parameters (?1, ?2 …); node:sqlite takes them by name.
      const used = [...new Set([...q.matchAll(/\?(\d+)/g)].map((m) => m[1]))]
      return Object.fromEntries(used.map((n) => [`?${n}`, args[+n - 1] ?? null]))
    }
    const run = <T>(how: (s: ReturnType<DatabaseSync["prepare"]>, p: Record<string, SQLInputValue>) => T) => {
      const s = db.prepare(q)
      return how(s, params())
    }
    return {
      bind: (...v) => stmt(q, v as SQLInputValue[]),
      run: async () => ({ meta: { changes: Number(run((s, p) => s.run(p)).changes) } }),
      first: async <T>() => (run((s, p) => s.get(p)) ?? null) as T | null,
      all: async <T>() => ({ results: run((s, p) => s.all(p)) as T[] }),
    }
  }
  return { prepare: (q) => stmt(q, []) }
}
export const env = (over: Partial<Env> = {}) => ({ DB: database(), ENCRYPTION_KEY: "test", ...over }) as Env
