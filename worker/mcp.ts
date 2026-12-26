// Notebooks as an MCP server. The caller has already been checked by the OAuth provider, and
// everything is scoped to that user. No tool can read a platform token, and none stops a task.
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server"
import { z } from "zod"
import type { Env } from "./env"
import { deps, submit, sync } from "./run"
import { detail, list, Refused, row } from "./tasks"
import type { Ref } from "./provider"
import { VIEWS, type Task } from "../src/lib/shared"

export type Props = { userId: number; client: string }

const reply = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }] })
const refuse = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true })
const iso = (t: number | null) => (t ? new Date(t).toISOString() : null)
const summary = (t: Task) => ({ id: t.id, name: t.name, status: t.status, sent_by: t.from, platform: t.platform, machine: t.machine, sent_at: iso(t.sent), started_at: iso(t.start), ended_at: iso(t.end), result: t.line })

export function server(env: Env, { userId, client }: Props) {
  const s = new McpServer({ name: "notebooks", version: "0.1.1" })
  const id = z.object({ id: z.string().max(20).describe("Task id") })
  const task = async (taskId: string) => {
    await sync(env, userId)
    return detail(env.DB, userId, taskId)
  }
  const missing = () => refuse("No such task.")

  s.registerTool("submit_task", {
    description: "Run Python code on the connected platform. Returns the task id at once; check on it later with get_task. To report a result line and figures, have the code write notebooks-result.json in its working folder: {\"summary\": \"...\", \"figures\": [[\"name\", \"value\"]]}.",
    inputSchema: z.object({
      name: z.string().max(60).describe("A short name for the task"),
      code: z.string().describe("Python code to run"),
      what: z.string().max(500).optional().describe("One or two sentences on what it does"),
      machine: z.enum(["GPU", "CPU", "TPU"]).optional().describe("Defaults to GPU"),
    }),
  }, async (args) => {
    try {
      const taskId = await submit(env, userId, args, client)
      const t = await detail(env.DB, userId, taskId)
      return reply({ id: taskId, status: t!.status, result: t!.line })
    } catch (e) {
      if (e instanceof Refused) return refuse(e.message)
      throw e
    }
  })
  s.registerTool("list_tasks", {
    description: "List tasks, 25 to a page.",
    inputSchema: z.object({ filter: z.enum(VIEWS.map(([k]) => k)).optional(), search: z.string().optional(), page: z.number().int().positive().optional() }),
  }, async (a) => {
    await sync(env, userId)
    const l = await list(env.DB, userId, { filter: a.filter, q: a.search, page: a.page })
    return reply({ page: l.page, pages: l.pages, total: l.total, tasks: l.groups.flatMap((g) => g.tasks).map(summary) })
  })
  s.registerTool("get_task", { description: "One task's status, times and result.", inputSchema: id }, async (a) => {
    const t = await task(a.id)
    return t ? reply({ ...summary(t), what: t.what, figures: t.figures, advice: t.fix, events: t.events.map((e) => ({ ...e, at: iso(e.at) })) }) : missing()
  })
  s.registerTool("get_logs", { description: "A task's log. It is available once the run has ended.", inputSchema: id }, async (a) => {
    const t = await task(a.id)
    return t ? reply({ id: t.id, status: t.status, log: t.log }) : missing()
  })
  s.registerTool("get_outputs", { description: "A task's result and output files, with temporary download links.", inputSchema: id }, async (a) => {
    const t = await task(a.id)
    if (!t) return missing()
    let links: { name: string; url: string }[] = []
    const r = await row(env.DB, userId, a.id)
    if (t.files.length && r?.provider_ref?.startsWith("{")) {
      const p = await deps.provider(env, userId, r.platform)
      links = p ? await p.outputs(JSON.parse(r.provider_ref) as Ref).then((o) => o.files, () => []) : []
    }
    return reply({ id: t.id, status: t.status, result: t.line, figures: t.figures, files: t.files.map((f) => ({ ...f, url: links.find((l) => l.name === f.name)?.url ?? null })) })
  })
  return s
}

export async function handleMcp(req: Request, env: Env, props: Props) {
  await env.DB.prepare("INSERT INTO mcp_clients (user_id, name, last_used_at) VALUES (?1, ?2, ?3) ON CONFLICT (user_id, name) DO UPDATE SET last_used_at = ?3").bind(props.userId, props.client, Date.now()).run()
  return createMcpHandler(() => server(env, props)).fetch(req)
}
