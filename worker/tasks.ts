// Every read and change of tasks. The browser (GraphQL) and AI tools (MCP) both come through here,
// and every query is scoped to one user.
import { MACHINES, PER_PAGE, SORTS, VIEWS, type Detail, type Filter, type Group, type Listing, type Machine, type Task, type View } from "../src/lib/shared"
import type { DB } from "./env"

export const CODE_LIMIT = 100_000
export const SENDS_PER_HOUR = 30
export class Refused extends Error {}

export type Row = {
  id: string; user_id: number; name: string; what: string; code: string; machine: Machine; sent_by: string; platform: string
  status: Task["status"]; provider_ref: string | null; stop_requested: number; next_check_at: number
  sent_at: number; started_at: number | null; ended_at: number | null
  result_line: string; figures: string; error: string; log: string; read_at: number | null; cleared_at: number | null
}

const NEED = "(status IN ('done','failed') AND cleared_at IS NULL)"
const WHERE: Record<Filter, string> = { all: "1", need: NEED, running: "ended_at IS NULL", done: "status = 'done'", failed: "status = 'failed'" }
const NEWEST = "ended_at IS NULL DESC, ended_at DESC, sent_at DESC, id"
const LIST = "id, name, what, code, machine, sent_by, platform, status, stop_requested, sent_at, started_at, ended_at, result_line, figures, error, read_at, cleared_at"

export const toTask = (r: Row): Task => ({
  id: r.id, name: r.name, what: r.what, code: r.code, machine: r.machine, from: r.sent_by, platform: r.platform,
  status: r.status, sent: r.sent_at, start: r.started_at, end: r.ended_at,
  line: r.result_line, figures: JSON.parse(r.figures), fix: r.error,
  unread: !!r.ended_at && !r.read_at && r.status !== "stopped",
  need: (r.status === "done" || r.status === "failed") && !r.cleared_at, stopping: !!r.stop_requested,
})

export function cleanView(v: Partial<Record<keyof View, unknown>>): View {
  const filter = VIEWS.some(([k]) => k === v.filter) ? (v.filter as Filter) : "all"
  const sort = SORTS.find((s) => s === v.sort) ?? "sent"
  return { filter, sort, by: String(v.by || "all").slice(0, 80), q: String(v.q ?? "").slice(0, 100), dir: Number(v.dir) === 1 ? 1 : -1, page: Math.max(1, Math.floor(Number(v.page)) || 1) }
}

function orderBy(v: View, now: number) {
  const dir = v.dir > 0 ? "ASC" : "DESC"
  const col: Record<string, string> = {
    name: "lower(name)", from: "sent_by", platform: "platform",
    status: "CASE status WHEN 'running' THEN 0 WHEN 'queued' THEN 1 WHEN 'failed' THEN 2 WHEN 'done' THEN 3 ELSE 4 END",
    took: `CASE WHEN started_at IS NULL THEN 0 ELSE coalesce(ended_at, ${Math.floor(now)}) - started_at END`,
    end: "coalesce(ended_at, 9e15)", line: "CASE WHEN ended_at IS NULL THEN '' ELSE result_line END",
  }
  return v.sort === "sent" ? NEWEST : `${col[v.sort]} ${dir}, sent_at DESC, id`
}

/** The filters a list is made of, as SQL. ?1 is always the user. */
function matching(userId: number, v: View) {
  const where = ["user_id = ?1", WHERE[v.filter]], args: unknown[] = [userId]
  if (v.by !== "all") where.push(`sent_by = ?${args.push(v.by)}`)
  if (v.q) where.push(`instr(lower(name || ' ' || what || ' ' || sent_by || ' ' || result_line), lower(?${args.push(v.q)})) > 0`)
  return { where: where.join(" AND "), args }
}

/** One page, with its groups and counts. `open` moves to the page that holds that task. */
export async function list(db: DB, userId: number, input: Partial<View>, open?: string | null, now = Date.now()): Promise<Listing> {
  const v = cleanView(input)
  const { where, args } = matching(userId, v)
  const grouped = v.filter === "all" && !v.q && v.sort === "sent"
  // Rank 0 needs a look, 1 is in progress, 2 is earlier. The order inside each follows the design.
  const rank = grouped ? `CASE WHEN ${NEED} THEN 0 WHEN ended_at IS NULL THEN 1 ELSE 2 END` : "0"
  const order = grouped ? `${rank}, CASE WHEN ended_at IS NULL THEN sent_at ELSE ended_at END DESC, id` : orderBy(v, now)

  const totals = (await db.prepare(`SELECT ${rank} AS r, COUNT(*) AS n, COALESCE(SUM(status = 'done'), 0) AS done FROM tasks WHERE ${where} GROUP BY r ORDER BY r`).bind(...args).all<{ r: number; n: number; done: number }>()).results
  const total = totals.reduce((s, g) => s + g.n, 0)
  const pages = Math.max(1, Math.ceil(total / PER_PAGE))
  let page = Math.min(v.page, pages)
  if (open) {
    const at = await db.prepare(`SELECT i FROM (SELECT id, row_number() OVER (ORDER BY ${order}) - 1 AS i FROM tasks WHERE ${where}) WHERE id = ?${args.length + 1}`).bind(...args, open).first<{ i: number }>()
    if (at) page = Math.floor(at.i / PER_PAGE) + 1
  }
  const rows = (await db.prepare(`SELECT ${LIST}, ${rank} AS r FROM tasks WHERE ${where} ORDER BY ${order} LIMIT ${PER_PAGE} OFFSET ${(page - 1) * PER_PAGE}`).bind(...args).all<Row & { r: number }>()).results
  const names = grouped ? ["Needs a look", "In progress", "Earlier"] : [""]
  const groups: Group[] = totals.map((g) => ({ name: names[g.r], count: g.n, canClear: grouped && g.r === 0 && g.done > 0, tasks: rows.filter((r) => r.r === g.r).map(toTask) })).filter((g) => g.tasks.length)

  const c = await db.prepare(`SELECT COUNT(*) AS "all", ${(["need", "running", "done", "failed"] as const).map((k) => `COALESCE(SUM(${WHERE[k]}), 0) AS "${k}"`).join(", ")}, COUNT(DISTINCT platform) AS platforms FROM tasks WHERE user_id = ?1`).bind(userId).first<Record<Filter, number> & { platforms: number }>()
  const { platforms, ...counts } = c!
  const senders = (await db.prepare("SELECT DISTINCT sent_by FROM tasks WHERE user_id = ?1 ORDER BY sent_by").bind(userId).all<{ sent_by: string }>()).results.map((s) => s.sent_by)
  return { groups, total, page, pages, all: counts.all, platforms, counts, senders }
}

export async function row(db: DB, userId: number, id: string) {
  return db.prepare("SELECT * FROM tasks WHERE id = ?1 AND user_id = ?2").bind(id, userId).first<Row>()
}

export async function detail(db: DB, userId: number, id: string): Promise<Detail | null> {
  const r = await row(db, userId, id)
  if (!r) return null
  const files = (await db.prepare("SELECT name, bytes FROM files WHERE task_id = ?1 ORDER BY name").bind(id).all<{ name: string; bytes: number | null }>()).results
  const events = (await db.prepare("SELECT type, at, detail FROM events WHERE task_id = ?1 ORDER BY at, id").bind(id).all<{ type: string; at: number; detail: string }>()).results
  return { ...toTask(r), log: r.log, files, events }
}

export async function event(db: DB, taskId: string, type: string, at: number, info = "") {
  await db.prepare("INSERT INTO events (task_id, type, at, detail) VALUES (?1, ?2, ?3, ?4)").bind(taskId, type, at, info).run()
}

const ABC = "abcdefghijklmnopqrstuvwxyz0123456789"
export const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map((b) => ABC[b % 36]).join("")

export type Draft = { name?: unknown; what?: unknown; code?: unknown; machine?: unknown }
export function checkDraft(d: Draft) {
  const name = String(d.name ?? "").trim()
  const what = String(d.what ?? "").trim().slice(0, 500) || "No description."
  const code = String(d.code ?? "")
  const machine = MACHINES.find((m) => m === (d.machine ?? "GPU"))
  if (!name) throw new Refused("Give the task a name so you can find it later.")
  if (name.length > 60) throw new Refused("A name can be 60 characters at most.")
  if (!code.trim()) throw new Refused("There is no code to run.")
  if (code.length > CODE_LIMIT) throw new Refused("The code is too long (100,000 characters at most).")
  if (!machine) throw new Refused("The machine is GPU, CPU or TPU.")
  return { name, what, code, machine }
}

export async function clear(db: DB, userId: number, id: string, now = Date.now()) {
  await db.prepare("UPDATE tasks SET cleared_at = ?3, read_at = coalesce(read_at, ?3) WHERE id = ?1 AND user_id = ?2 AND ended_at IS NOT NULL").bind(id, userId, now).run()
}
export async function markRead(db: DB, userId: number, id: string, now = Date.now()) {
  await db.prepare("UPDATE tasks SET read_at = ?3 WHERE id = ?1 AND user_id = ?2 AND read_at IS NULL AND ended_at IS NOT NULL").bind(id, userId, now).run()
}
/** Only the finished tasks in the current list, on every page. Failures stay. */
export async function clearDone(db: DB, userId: number, input: Partial<View>, now = Date.now()) {
  const { where, args } = matching(userId, cleanView(input))
  const n = args.length + 1
  await db.prepare(`UPDATE tasks SET cleared_at = ?${n}, read_at = coalesce(read_at, ?${n}) WHERE ${where} AND status = 'done' AND cleared_at IS NULL`).bind(...args, now).run()
}

export async function notifications(db: DB, userId: number) {
  const rows = (await db.prepare("SELECT id, name, status, ended_at AS \"end\", read_at IS NULL AS unread FROM tasks WHERE user_id = ?1 AND status IN ('done','failed') ORDER BY ended_at DESC LIMIT 6").bind(userId).all<{ id: string; name: string; status: Task["status"]; end: number; unread: number }>()).results
  const n = await db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE user_id = ?1 AND status IN ('done','failed') AND read_at IS NULL").bind(userId).first<{ n: number }>()
  return { unread: n!.n, latest: rows.map((r) => ({ ...r, unread: !!r.unread })) }
}
