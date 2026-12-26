import { describe, expect, it } from "vitest"
import type { Provider } from "../../worker/provider"
import { PlatformError, Unreachable } from "../../worker/provider"
import { check, stop, submit, sync, type Deps } from "../../worker/run"
import { seed } from "../../worker/seed"
import { clear, clearDone, detail, list, notifications, row } from "../../worker/tasks"
import type { Status } from "../../src/lib/shared"
import { env } from "./db"

function fake(start = 1_800_000_000_000) {
  const state = { now: start, status: "running" as Status, down: false, cancelled: 0, log: [{ stream: "stdout", time: 20, text: "end\n" }], files: [] as { name: string; url: string }[] }
  const provider: Provider = {
    submit: async (t) => ({ owner: "me", slug: t.id, version: 1 }),
    cancel: async () => { state.cancelled++ },
    status: async () => { if (state.down) throw new Unreachable("down"); return { state: state.status } },
    outputs: async () => ({ log: state.log, files: state.files }),
  }
  const d: Deps = {
    provider: async () => provider,
    fetch: (async (url: string, init?: RequestInit) =>
      init?.method === "HEAD" ? new Response(null, { headers: { "Content-Length": "42" } }) : new Response(url.includes("result") ? '{"summary":"Found 48","figures":[["Topics","48"]]}' : "")) as typeof fetch,
    now: () => state.now,
  }
  return { state, provider, d }
}
const draft = { name: "Probe", code: "print(1)" }
const due = async (e: ReturnType<typeof env>, f: ReturnType<typeof fake>) => { f.state.now += 400_000; await sync(e, 1, f.d) }

describe("a task's life", () => {
  it("goes from waiting to running to finished, with its result and files", async () => {
    const e = env(), f = fake()
    const id = await submit(e, 1, draft, "You", f.d)
    expect((await row(e.DB, 1, id))!.status).toBe("queued")
    await due(e, f)
    expect((await row(e.DB, 1, id))!.status).toBe("running")
    f.state.status = "done"
    f.state.files = [{ name: "notebooks-result.json", url: "https://www.kaggleusercontent.com/result" }]
    await due(e, f)
    const t = (await detail(e.DB, 1, id))!
    expect(t).toMatchObject({ status: "done", line: "Found 48", figures: [["Topics", "48"]], need: true, unread: true, log: "end" })
    expect(t.files).toEqual([{ name: "notebooks-result.json", bytes: 42 }])
    expect(t.events.map((x) => x.type)).toEqual(["sent", "running", "done"])
  })

  it("never leaves a finished state, and a repeated check changes nothing", async () => {
    const e = env(), f = fake()
    const id = await submit(e, 1, draft, "You", f.d)
    f.state.status = "done"
    await due(e, f)
    const before = (await row(e.DB, 1, id))!
    f.state.status = "running"
    await check(e, before, f.d)
    await due(e, f)
    expect((await row(e.DB, 1, id))!.status).toBe("done")
    expect((await detail(e.DB, 1, id))!.events.filter((x) => x.type === "done")).toHaveLength(1)
  })

  it("keeps the last status when the platform can't be reached", async () => {
    const e = env(), f = fake()
    const id = await submit(e, 1, draft, "You", f.d)
    f.state.down = true
    await due(e, f)
    expect((await row(e.DB, 1, id))!.status).toBe("queued")
  })

  it("says why a run failed", async () => {
    const e = env(), f = fake()
    const id = await submit(e, 1, draft, "You", f.d)
    f.state.status = "failed"
    f.state.log = [{ stream: "stderr", time: 2, text: "Traceback\nValueError: boom\n[NbConvertApp] Converting\n" }]
    await due(e, f)
    expect((await row(e.DB, 1, id))!.result_line).toBe("ValueError: boom")
  })

  it("records a refused send as failed", async () => {
    const e = env(), f = fake()
    f.provider.submit = async () => { throw new PlatformError("No GPU left") }
    const id = await submit(e, 1, draft, "You", f.d)
    expect(await row(e.DB, 1, id)).toMatchObject({ status: "failed", result_line: "Not sent: No GPU left" })
  })

  it("shows Stopped only once the platform confirms, and keeps a result that won the race", async () => {
    const e = env(), f = fake()
    const a = await submit(e, 1, draft, "You", f.d)
    const b = await submit(e, 1, draft, "You", f.d)
    await stop(e, 1, a, f.d)
    await stop(e, 1, b, f.d)
    expect(f.state.cancelled).toBe(2)
    expect((await row(e.DB, 1, a))!.status).toBe("queued")
    f.state.status = "stopped"
    await check(e, (await row(e.DB, 1, a))!, f.d)
    f.state.status = "done"
    await check(e, (await row(e.DB, 1, b))!, f.d)
    expect((await row(e.DB, 1, a))!.status).toBe("stopped")
    expect((await row(e.DB, 1, b))!.status).toBe("done")
    expect((await notifications(e.DB, 1)).latest.map((n) => n.id)).toEqual([b])
  })

  it("is private to its owner", async () => {
    const e = env(), f = fake()
    const id = await submit(e, 1, draft, "You", f.d)
    expect(await detail(e.DB, 2, id)).toBeNull()
    expect((await list(e.DB, 2, {}, id)).total).toBe(0)
    await expect(stop(e, 2, id, f.d)).rejects.toThrow("No such task.")
    await clear(e.DB, 2, id)
    expect((await row(e.DB, 1, id))!.cleared_at).toBeNull()
  })

  it("limits how much can be sent", async () => {
    const e = env(), f = fake()
    for (let i = 0; i < 30; i++) await submit(e, 1, draft, "You", f.d)
    await expect(submit(e, 1, draft, "You", f.d)).rejects.toThrow("30 tasks")
    await expect(submit(e, 1, { name: "", code: "x" }, "You", f.d)).rejects.toThrow("name")
  })
})

describe("the list with 200 tasks", () => {
  const made = async () => {
    const e = env()
    for (let i = 0; i < 200; i++) {
      const status = i < 2 ? "running" : i % 10 === 0 ? "failed" : "done"
      await e.DB.prepare("INSERT INTO tasks (id, user_id, name, what, code, machine, sent_by, platform, status, sent_at, ended_at, result_line, cleared_at) VALUES (?1, 1, ?2, '', '', 'CPU', ?3, 'Kaggle', ?4, ?5, ?6, '', ?7)")
        .bind(`t${i}`, `Task ${String(i).padStart(3, "0")}`, i % 2 ? "Cursor" : "You", status, 1000 + i, status === "running" ? null : 5000 + i, i % 5 === 0 ? null : 1).run()
    }
    return e
  }
  const ids = (l: Awaited<ReturnType<typeof list>>) => l.groups.flatMap((g) => g.tasks.map((t) => t.id))

  it("pages across the groups, with each group's full count", async () => {
    const e = await made()
    const first = await list(e.DB, 1, {})
    expect(first).toMatchObject({ total: 200, pages: 8, page: 1 })
    expect(first.groups.map((g) => [g.name, g.count])).toEqual([["Needs a look", 39]])
    expect((await list(e.DB, 1, { page: 2 })).groups.map((g) => [g.name, g.count])).toEqual([["Needs a look", 39], ["In progress", 2], ["Earlier", 159]])
    const all: string[] = []
    for (let p = 1; p <= 8; p++) all.push(...ids(await list(e.DB, 1, { page: p })))
    expect(new Set(all).size).toBe(200)
    const open = all[130]
    expect((await list(e.DB, 1, {}, open)).page).toBe(6)
  })

  it("filters, searches and sorts without groups", async () => {
    const e = await made()
    const failed = await list(e.DB, 1, { filter: "failed" })
    expect(failed.total).toBe(19)
    expect(failed.groups.map((g) => g.name)).toEqual([""])
    expect(failed.counts).toEqual({ all: 200, need: 39, running: 2, done: 179, failed: 19 })
    expect((await list(e.DB, 1, { q: "task 19" })).total).toBe(10)
    expect((await list(e.DB, 1, { by: "Cursor" })).total).toBe(100)
    expect(ids(await list(e.DB, 1, { sort: "name", dir: 1 }))[0]).toBe("t0")
    expect(ids(await list(e.DB, 1, { sort: "name", dir: -1 }))[0]).toBe("t199")
    expect((await list(e.DB, 1, { q: "%" })).total).toBe(0)
  })

  it("clears the finished tasks of the current list, and leaves failures", async () => {
    const e = await made()
    await clearDone(e.DB, 1, { filter: "need" })
    expect((await list(e.DB, 1, {})).counts.need).toBe(19)
  })
})

it("seeds preview guests with more than one page", async () => {
  const e = env({ PREVIEW: "1" })
  await seed(e.DB, -5)
  expect((await list(e.DB, -5, {})).pages).toBe(2)
})
