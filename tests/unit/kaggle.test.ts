import { describe, expect, it } from "vitest"
import { auth, safeNext } from "../../worker/auth"
import { clientName } from "../../worker/consent"
import { open, seal } from "../../worker/crypto"
import { checkUrl, kaggle, titleFor } from "../../worker/kaggle"
import { cleanLog, readResult } from "../../worker/result"
import { env } from "./db"

const answer = (value: unknown, isError = false) => new Response(`event: message\ndata: ${JSON.stringify({ result: { isError, content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }] } })}\n\n`)

describe("Kaggle", () => {
  it("only ever sends the token to Kaggle over HTTPS", () => {
    expect(checkUrl("https://www.kaggle.com/mcp")).toBe("https://www.kaggle.com/mcp")
    for (const bad of ["http://www.kaggle.com/mcp", "https://evil.example/mcp", "https://www.kaggle.com.evil.example", "https://a@www.kaggle.com/mcp", "nonsense"])
      expect(() => checkUrl(bad)).toThrow()
  })

  it("always sends private runs and reads the reference back", async () => {
    let sent: Record<string, unknown> = {}
    const k = kaggle("KGAT_secret", undefined, (async (_: string, init: RequestInit) => {
      sent = JSON.parse(init.body as string).params.arguments.request
      expect(init.redirect).toBe("manual")
      return answer({ ref: "/code/me/probe-abc", version_number: 1 })
    }) as typeof fetch)
    expect(await k.submit({ id: "abc", name: "Probe", code: "print(1)", machine: "GPU" })).toEqual({ owner: "me", slug: "probe-abc", version: 1 })
    expect(sent).toMatchObject({ isPrivate: true, hasIsPrivate: true, enableGpu: true, enableTpu: false, kernelExecutionType: "SaveAndRunAll" })
  })

  it("never repeats the token in an error", async () => {
    const k = kaggle("KGAT_secret", undefined, (async () => answer("bad KGAT_secret", true)) as typeof fetch)
    await expect(k.status({ owner: "a", slug: "b", version: 1 })).rejects.toThrow("bad …")
  })

  it("cancels by the session number found in the log's address", async () => {
    const calls: unknown[] = []
    const k = kaggle("t", undefined, (async (_: string, init: RequestInit) => {
      const p = JSON.parse(init.body as string).params
      calls.push([p.name, p.arguments.request])
      return answer(p.name === "download_notebook_output" ? { url: "https://www.kaggleusercontent.com/kf/388285240/x" } : {})
    }) as typeof fetch)
    await k.cancel({ owner: "me", slug: "probe", version: 1 })
    expect(calls[1]).toEqual(["cancel_notebook_session", { kernelSessionId: 388285240 }])
  })

  it("makes short titles that are unique to the task", () => {
    expect(titleFor({ id: "abc1234567", name: "Find topics in 20,000 abstracts, and then some more words" }).length).toBeLessThanOrEqual(50)
    expect(titleFor({ id: "abc", name: "研究" })).toBe("task abc")
  })
})

it("treats the result file and log as untrusted", () => {
  expect(readResult("x".repeat(30_000))).toBeNull()
  expect(readResult("not json")).toBeNull()
  expect(readResult('{"summary":{"a":1},"figures":[["k",2],"no",[1]]}')).toEqual({ summary: "", figures: [["k", "2"]] })
  expect(cleanLog([{ stream: "stderr", time: 1, text: "/usr/local/lib/python3.13/dist-packages/mistune.py:435: SyntaxWarning: x\n  cells\nreal\n[NbConvertApp] y\n" }])).toBe("real")
})

it("stores tokens encrypted", async () => {
  const e = env()
  const sealed = await seal(e, "KGAT_secret")
  expect(sealed).not.toContain("KGAT")
  expect(await open(e, sealed)).toBe("KGAT_secret")
})

it("lets nobody in without the list, and only redirects within the site", async () => {
  expect(safeNext("/tasks/abc?from=1")).toBe("/tasks/abc?from=1")
  // AI tools don't all encode the addresses inside their sign-in request.
  const raw = "/authorize?redirect_uri=http://localhost:9999/callback&resource=https://x/mcp&state=a*b"
  expect(safeNext(raw)).toBe(raw)
  for (const bad of ["//evil.example", "https://evil.example", "/\\evil.example", null]) expect(safeNext(bad)).toBe("/tasks")
  const url = new URL("https://x/auth/logout")
  const res = await auth(new Request(url, { method: "POST", headers: { Origin: "https://evil.example" } }), url, env())
  expect(res.status).toBe(405)
  expect(clientName("claude-code (notebooks)")).toBe("Claude Code")
})
