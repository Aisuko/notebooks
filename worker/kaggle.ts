// Kaggle, through its MCP server. Behaviour checked against the live service (December 2026):
// - every tool takes one `request` object, and optional fields need their `has…` flag;
// - a title already in use is refused, so each task gets its own notebook;
// - the log stays empty until the run ends;
// - cancel needs the session ID, which only appears in the path of an output download URL.
import { PlatformError, Unreachable, type Output, type Provider, type Ref, type TaskInput } from "./provider"
import type { Status } from "../src/lib/shared"

export const KAGGLE_URL = "https://www.kaggle.com/mcp"
const STATES: Record<string, Status> = { QUEUED: "queued", NEW_SCRIPT: "queued", RUNNING: "running", CANCEL_REQUESTED: "running", COMPLETE: "done", ERROR: "failed", CANCEL_ACKNOWLEDGED: "stopped" }

/** The token is only ever sent to Kaggle, over HTTPS. */
export function checkUrl(raw: string) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new PlatformError("The MCP URL has to start with https://")
  }
  if (url.protocol !== "https:") throw new PlatformError("The MCP URL has to start with https://")
  if (url.hostname !== "www.kaggle.com" || url.port || url.username || url.password) throw new PlatformError("For Kaggle the MCP URL has to be on www.kaggle.com.")
  return url.href
}
export const isKaggleFile = (raw: string) => /^https:\/\/www\.kaggleusercontent\.com\//.test(raw)

/** A title of at most 50 characters whose slug is unique to the task. */
export function titleFor(t: { id: string; name: string }) {
  const words = t.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 36).trim()
  return `${words || "task"} ${t.id}`
}

export function kaggle(token: string, url: string = KAGGLE_URL, send: typeof fetch = (...a) => fetch(...a)): Provider & { check(): Promise<void> } {
  const target = checkUrl(url)
  async function call<T = Record<string, unknown>>(name: string, request: Record<string, unknown>): Promise<T> {
    let res: Response, text: string
    try {
      res = await send(target, {
        method: "POST",
        redirect: "manual",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { request } } }),
      })
      text = await res.text()
    } catch {
      throw new Unreachable("Kaggle could not be reached.")
    }
    if (res.status === 401 || res.status === 403) throw new Unreachable("Kaggle did not accept the token.")
    if (!res.ok) throw new Unreachable(`Kaggle answered ${res.status}.`)
    let body: { result?: { isError?: boolean; content?: { text?: string }[] }; error?: { message?: string } }
    try {
      body = JSON.parse(/^data: ?(.*)$/m.exec(text)?.[1] ?? text)
    } catch {
      throw new Unreachable("Kaggle sent an answer that could not be read.")
    }
    const out = body.result?.content?.[0]?.text ?? body.error?.message ?? ""
    if (!body.result || body.result.isError) throw new PlatformError(out.split(token).join("…").slice(0, 300) || "Kaggle refused the request.")
    try {
      return JSON.parse(out) as T
    } catch {
      throw new Unreachable("Kaggle sent an answer that could not be read.")
    }
  }
  const at = (ref: Ref) => ({ userName: ref.owner, kernelSlug: ref.slug })

  return {
    async check() {
      await call("get_accelerator_quota", {})
    },
    async submit(t: TaskInput) {
      const flags: Record<string, unknown> = {
        newTitle: titleFor(t), text: t.code, language: "python", kernelType: "script", kernelExecutionType: "SaveAndRunAll",
        // Always private: a person's code must never become public by accident.
        isPrivate: true, enableInternet: true, enableGpu: t.machine === "GPU", enableTpu: t.machine === "TPU",
      }
      const request: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(flags)) Object.assign(request, { [k]: v, [`has${k[0].toUpperCase()}${k.slice(1)}`]: true })
      const r = await call<{ ref?: string; version_number?: number; error?: string }>("save_notebook", request)
      const [, owner, slug] = /\/code\/([^/]+)\/([^/]+)/.exec(r.ref ?? "") ?? []
      if (r.error || !slug) throw new PlatformError(r.error?.slice(0, 300) || "Kaggle did not start the run.")
      return { owner, slug, version: r.version_number ?? 1 }
    },
    async cancel(ref) {
      const r = await call<{ url?: string }>("download_notebook_output", { ownerSlug: ref.owner, kernelSlug: ref.slug, filePath: `${ref.slug}.log`, hasFilePath: true })
      const session = /\/kf\/(\d+)\//.exec(r.url ?? "")?.[1]
      if (!session) throw new PlatformError("Kaggle can't stop this run yet. Try again in a moment.")
      await call("cancel_notebook_session", { kernelSessionId: Number(session) })
    },
    async status(ref) {
      const r = await call<{ status?: string }>("get_notebook_session_status", at(ref))
      const state = STATES[r.status ?? ""]
      if (!state) throw new Unreachable("Kaggle reported a status that is not known.")
      return { state }
    },
    async outputs(ref) {
      const out: Output = { log: [], files: [] }
      let page: string | undefined
      for (let i = 0; i < 5; i++) {
        const r = await call<{ log?: string; files?: { url: string; file_name: string }[]; next_page_token?: string; nextPageToken?: string }>(
          "list_notebook_session_output", { ...at(ref), ...(page ? { pageToken: page, hasPageToken: true } : {}) })
        out.files.push(...(r.files ?? []).map((f) => ({ name: f.file_name, url: f.url })))
        if (i === 0 && r.log) out.log = readLog(r.log)
        page = r.next_page_token || r.nextPageToken
        if (!page) break
      }
      return out
    },
  }
}

export function readLog(raw: string): Output["log"] {
  try {
    return (JSON.parse(raw) as { stream_name: string; time: number; data: string }[]).map((l) => ({ stream: l.stream_name, time: l.time, text: l.data }))
  } catch {
    return [{ stream: "stdout", time: 0, text: raw }]
  }
}
