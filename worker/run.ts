// Sends tasks to a platform, follows them and stops them.
import type { Env } from "./env"
import { open } from "./crypto"
import { kaggle } from "./kaggle"
import { PlatformError, Unreachable, type Provider, type Ref } from "./provider"
import { cleanLog, errorLine, fixFor, readResult, RESULT_FILE, RESULT_LIMIT } from "./result"
import { checkDraft, clear, event, newId, Refused, row, SENDS_PER_HOUR, type Draft, type Row } from "./tasks"

export type Deps = { provider(env: Env, userId: number, platform: string): Promise<Provider | null>; fetch: typeof fetch; now(): number }

export const deps: Deps = {
  async provider(env, userId, platform) {
    const c = await env.DB.prepare("SELECT token, mcp_url FROM connections WHERE user_id = ?1 AND platform = ?2").bind(userId, platform).first<{ token: string; mcp_url: string }>()
    return c && platform === "Kaggle" ? kaggle(await open(env, c.token), c.mcp_url) : null
  },
  fetch: (...a) => fetch(...a),
  now: () => Date.now(),
}

/** Sample tasks on previews have no run behind them. */
const DEMO = "demo"
/** Seconds between checks grow as a run gets older: 10 seconds at first, 5 minutes at most. */
export const delay = (ageMs: number) => Math.min(300_000, Math.max(10_000, ageMs / 20))

export async function submit(env: Env, userId: number, draft: Draft & { from?: unknown }, sentBy: string, d: Deps = deps) {
  const t = checkDraft(draft)
  const platform = "Kaggle"
  const provider = await d.provider(env, userId, platform)
  if (!provider) throw new Refused("Connect a platform first, in Settings.")
  const now = d.now()
  const sent = await env.DB.prepare("SELECT COUNT(*) AS n FROM tasks WHERE user_id = ?1 AND sent_at > ?2 AND coalesce(provider_ref, '') != 'demo'").bind(userId, now - 3_600_000).first<{ n: number }>()
  if (sent!.n >= SENDS_PER_HOUR) throw new Refused(`At most ${SENDS_PER_HOUR} tasks can be sent in an hour.`)
  const id = newId()
  await env.DB.prepare("INSERT INTO tasks (id, user_id, name, what, code, machine, sent_by, platform, status, sent_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'queued', ?9)")
    .bind(id, userId, t.name, t.what, t.code, t.machine, sentBy, platform, now).run()
  await event(env.DB, id, "sent", now, sentBy)
  try {
    const ref = await provider.submit({ id, name: t.name, code: t.code, machine: t.machine })
    await env.DB.prepare("UPDATE tasks SET provider_ref = ?2, next_check_at = ?3 WHERE id = ?1").bind(id, JSON.stringify(ref), now + 5000).run()
    // A new run made from an old one takes the old one out of "Needs a look".
    if (typeof draft.from === "string") await clear(env.DB, userId, draft.from, now)
  } catch (e) {
    if (!(e instanceof PlatformError || e instanceof Unreachable)) throw e
    await finish(env, { id, started_at: null, sent_at: now }, { status: "failed", end: d.now(), line: `Not sent: ${e.message}`.slice(0, 200) })
  }
  return id
}

type End = { status: "done" | "failed" | "stopped"; end: number; line: string; figures?: [string, string][]; fix?: string; log?: string; start?: number | null }

/** Ends a task once. A finished, failed or stopped task never changes again. */
async function finish(env: Env, t: Pick<Row, "id" | "started_at" | "sent_at">, e: End) {
  const r = await env.DB.prepare("UPDATE tasks SET status = ?2, ended_at = ?3, result_line = ?4, figures = ?5, error = ?6, log = ?7, started_at = ?8, stop_requested = 0 WHERE id = ?1 AND status IN ('queued','running')")
    .bind(t.id, e.status, e.end, e.line, JSON.stringify(e.figures ?? []), e.fix ?? "", e.log ?? "", e.start === undefined ? t.started_at : e.start).run()
  if (r.meta.changes) await event(env.DB, t.id, e.status, e.end)
  return !!r.meta.changes
}

async function sizeOf(url: string, d: Deps) {
  try {
    const r = await d.fetch(url, { method: "HEAD" })
    const n = Number(r.headers.get("Content-Length"))
    return r.ok && n >= 0 && r.headers.has("Content-Length") ? n : null
  } catch {
    return null
  }
}

async function collect(env: Env, t: Row, ref: Ref, state: End["status"], provider: Provider, d: Deps) {
  const out = await provider.outputs(ref)
  const log = cleanLog(out.log)
  const now = d.now()
  // The platform gives no start time; the last line of the log says how long the code ran.
  const ran = Math.round((out.log.at(-1)?.time ?? 0) * 1000)
  const start = t.started_at ?? (ran ? Math.max(t.sent_at, now - ran) : null)
  let result = null
  const file = out.files.find((f) => f.name === RESULT_FILE)
  if (file && state === "done") {
    const r = await d.fetch(file.url, { headers: { Range: `bytes=0-${RESULT_LIMIT}` } })
    if (r.ok) result = readResult(await r.text())
  }
  const files = out.files.slice(0, 50)
  const sizes = await Promise.all(files.slice(0, 20).map((f) => sizeOf(f.url, d)))
  for (const [i, f] of files.entries())
    await env.DB.prepare("INSERT OR REPLACE INTO files (task_id, name, bytes) VALUES (?1, ?2, ?3)").bind(t.id, f.name.slice(0, 200), sizes[i] ?? null).run()
  const count = files.length === 1 ? "1 file" : `${files.length} files`
  const line = state === "stopped" ? "Stopped by you" : state === "failed" ? errorLine(log) : result?.summary || (files.length ? `Finished, ${count}` : "Finished, no files")
  await finish(env, t, { status: state, end: now, line, figures: result?.figures, fix: state === "failed" ? fixFor(log) : "", log, start })
}

/** Asks the platform about one unfinished task and records what changed. Safe to run twice. */
export async function check(env: Env, t: Row, d: Deps = deps) {
  const now = d.now()
  // Claim the check, so that two callers don't both ask.
  const claim = await env.DB.prepare("UPDATE tasks SET next_check_at = ?3 WHERE id = ?1 AND next_check_at = ?2 AND status IN ('queued','running')")
    .bind(t.id, t.next_check_at, now + delay(now - t.sent_at)).run()
  if (!claim.meta.changes) return
  if (!t.provider_ref) {
    if (now - t.sent_at > 600_000) await finish(env, t, { status: "failed", end: now, line: "Not sent: the request was interrupted." })
    return
  }
  try {
    const provider = await d.provider(env, t.user_id, t.platform)
    if (!provider) return
    const ref = JSON.parse(t.provider_ref) as Ref
    const { state } = await provider.status(ref)
    if (state === "running" && t.status === "queued") {
      const r = await env.DB.prepare("UPDATE tasks SET status = 'running', started_at = ?2 WHERE id = ?1 AND status = 'queued'").bind(t.id, now).run()
      if (r.meta.changes) await event(env.DB, t.id, "running", now)
    } else if (state === "done" || state === "failed" || state === "stopped") {
      try {
        await collect(env, t, ref, state, provider, d)
      } catch (e) {
        // A stopped run has nothing worth waiting for.
        if (state !== "stopped") throw e
        await finish(env, t, { status: "stopped", end: now, line: "Stopped by you" })
      }
    }
  } catch (e) {
    // Not knowing is not failing: keep the last status and try again later.
    if (!(e instanceof PlatformError || e instanceof Unreachable)) console.error("check failed", t.id, e instanceof Error ? e.message : "")
  }
}

/** Checks the unfinished tasks that are due, for one user or for everyone. */
export async function sync(env: Env, userId?: number, d: Deps = deps, limit = 20) {
  const q = `SELECT * FROM tasks WHERE status IN ('queued','running') AND next_check_at <= ?1 AND coalesce(provider_ref, '') != '${DEMO}' ${userId === undefined ? "" : "AND user_id = ?2"} ORDER BY next_check_at LIMIT ${limit}`
  const due = (await env.DB.prepare(q).bind(...(userId === undefined ? [d.now()] : [d.now(), userId])).all<Row>()).results
  await Promise.all(due.map((t) => check(env, t, d)))
}

/** Cancels on the platform first; the task shows "Stopped" once the platform confirms. */
export async function stop(env: Env, userId: number, id: string, d: Deps = deps) {
  const t = await row(env.DB, userId, id)
  if (!t) throw new Refused("No such task.")
  if (t.ended_at) return
  if (t.provider_ref === DEMO) {
    await finish(env, t, { status: "stopped", end: d.now(), line: "Stopped by you", log: t.started_at ? "stopped before it finished" : "stopped before it started" })
    return
  }
  const provider = t.provider_ref ? await d.provider(env, userId, t.platform) : null
  if (!provider) throw new Refused("This task can't be stopped right now.")
  try {
    await provider.cancel(JSON.parse(t.provider_ref!) as Ref)
  } catch (e) {
    if (e instanceof PlatformError || e instanceof Unreachable) throw new Refused(e.message)
    throw e
  }
  await env.DB.prepare("UPDATE tasks SET stop_requested = 1, next_check_at = 0 WHERE id = ?1 AND status IN ('queued','running')").bind(id).run()
}
