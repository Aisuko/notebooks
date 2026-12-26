import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
import { createHash, randomBytes } from "node:crypto"

const signIn = async (page: Page) => {
  await page.goto("/")
  await page.getByRole("link", { name: "Sign in with GitHub" }).first().click()
  await expect(page).toHaveURL("/tasks")
}
const errors = (page: Page) => {
  const seen: string[] = []
  page.on("pageerror", (e) => seen.push(e.message))
  page.on("console", (m) => m.type() === "error" && seen.push(m.text()))
  return seen
}
const serious = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`)

test("the homepage is for signed-out visitors, and app pages ask for sign-in", async ({ page, request }) => {
  const seen = errors(page)
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Every task, every platform, one board" })).toBeAttached()
  await expect(page.locator(".board .c")).not.toHaveCount(0)
  expect(await serious(page)).toEqual([])
  const res = await request.get("/tasks/abc?q=1", { maxRedirects: 0 })
  expect(res.status()).toBe(302)
  expect(res.headers().location).toBe("/auth/login?next=%2Ftasks%2Fabc%3Fq%3D1")
  expect((await request.post("/graphql", { data: { query: '{ tasks }' } }).then((r) => r.json())).errors[0].message).toBe("Sign in first.")
  expect((await request.get("/files/abc/x.csv")).status()).toBe(401)
  expect((await request.post("/mcp", { data: {} })).status()).toBe(401)
  await signIn(page)
  await page.goto("/")
  await expect(page).toHaveURL("/tasks")
  await page.goBack()
  await expect(page.locator("#home")).toHaveCount(0)
  expect(seen).toEqual([])
})

test("the table: groups, rows, paging, filters, search and keyboard", async ({ page }) => {
  const seen = errors(page)
  await signIn(page)
  await expect(page.getByText("1 to 25 of 35")).toBeVisible()
  await expect(page.locator("tr.grp").first()).toContainText("Needs a look")
  await page.getByRole("link", { name: "Transcribe the interview audio" }).click()
  await expect(page.locator("tr.open")).toContainText("The GPU ran out of memory")
  await expect(page).toHaveURL(/\/tasks\/s/)
  await page.reload()
  await expect(page.locator("tr.open")).toContainText("Timeline")
  expect(await serious(page)).toEqual([])
  await page.keyboard.press("Escape")
  await expect(page.locator("tr.open")).toHaveCount(0)

  await page.getByRole("button", { name: "Next" }).click()
  await expect(page.getByText("26 to 35 of 35")).toBeVisible()
  await page.getByRole("button", { name: /^Failed/ }).click()
  await expect(page.locator("tr.row")).toHaveCount(1)

  await page.getByRole("button", { name: /^All/ }).click()
  await page.locator("#q").pressSequentially("house", { delay: 40 })
  await expect(page.locator("#q")).toBeFocused()
  await expect(page.locator("#q")).toHaveValue("house")
  await expect(page).toHaveURL(/q=house/)
  await page.keyboard.press("ArrowDown")
  await expect(page.locator("tr.row td.n a").first()).toBeFocused()

  await page.goto("/tasks")
  const stop = page.getByRole("link", { name: "Fine-tune OpenELM 270M" })
  await stop.click()
  await page.getByRole("button", { name: "Stop task" }).click()
  await page.getByRole("button", { name: "Press again to stop it" }).click()
  await expect(page.locator("tr.row.on")).toContainText("Stopped")

  await page.goto("/tasks")
  await page.getByRole("button", { name: "Fix Transcribe the interview audio" }).click()
  await expect(page.locator("#name")).toHaveValue("Transcribe the interview audio")
  await expect(page.getByText("Connect a platform first")).toBeVisible()
  expect(seen).toEqual([])
})

test("settings, theme and a narrow screen", async ({ page }) => {
  const seen = errors(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await signIn(page)
  await expect(page.locator("tr.row").first()).toBeVisible()
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(await overflow()).toBeLessThanOrEqual(0)
  await page.goto("/settings")
  await expect(page).toHaveURL("/settings/platforms")
  await page.getByLabel("API token").fill("x")
  await page.getByLabel("MCP URL", { exact: true }).fill("https://evil.example/mcp")
  await page.getByRole("button", { name: "Connect Kaggle" }).click()
  await expect(page.getByRole("alert")).toContainText("www.kaggle.com")
  expect(await serious(page)).toEqual([])
  await page.goto("/settings/appearance")
  await page.getByText("Dark", { exact: true }).click()
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark")
  await page.goto("/tasks")
  await expect(page.locator("tr.row").first()).toBeVisible()
  expect(await serious(page)).toEqual([])
  await page.getByRole("button", { name: /Your profile/ }).click()
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page).toHaveURL("/")
  expect(await overflow()).toBeLessThanOrEqual(0)
  expect(seen).toEqual([])
})

test("an AI tool signs in with OAuth, uses the tools and sees only its owner's tasks", async ({ page, request, baseURL }) => {
  const challenge = await request.post("/mcp", { data: {} })
  expect(challenge.headers()["www-authenticate"]).toContain("resource_metadata")
  const redirect = "http://localhost:9999/callback"
  const client = await request.post("/oauth/register", { data: { client_name: "claude-code (notebooks)", redirect_uris: [redirect], token_endpoint_auth_method: "none" } }).then((r) => r.json())
  const verifier = randomBytes(32).toString("base64url")
  const q = new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: redirect, state: "s", scope: "tasks", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", resource: `${baseURL}/mcp` })
  // Signed out, and with the addresses left unencoded: sign-in still comes back to the approval page.
  await page.goto(`/authorize?${q.toString().replace(/%3A/g, ":").replace(/%2F/g, "/")}`)
  await expect(page.getByRole("heading")).toContainText("claude-code")
  // Nothing listens on the tool's address here; the request to it carries the code.
  const back = page.waitForRequest((r) => r.url().startsWith(redirect))
  await page.getByRole("button", { name: "Allow" }).click()
  const code = new URL((await back).url()).searchParams.get("code")!
  const token = await request.post("/oauth/token", { form: { grant_type: "authorization_code", code, client_id: client.client_id, redirect_uri: redirect, code_verifier: verifier, resource: `${baseURL}/mcp` } }).then((r) => r.json())
  expect(token.access_token).toBeTruthy()
  const rpc = async (method: string, params: unknown) => {
    const res = await request.post("/mcp", { headers: { Authorization: `Bearer ${token.access_token}`, Accept: "application/json, text/event-stream" }, data: { jsonrpc: "2.0", id: 1, method, params } })
    const text = await res.text()
    return JSON.parse(/^data: ?(.*)$/m.exec(text)?.[1] ?? text).result
  }
  expect((await rpc("tools/list", {})).tools.map((t: { name: string }) => t.name)).toEqual(["submit_task", "list_tasks", "get_task", "get_logs", "get_outputs"])
  const call = async (name: string, args: unknown) => (await rpc("tools/call", { name, arguments: args })).content[0].text as string
  const list = JSON.parse(await call("list_tasks", { filter: "failed" }))
  expect(list.total).toBe(1)
  expect(JSON.parse(await call("get_logs", { id: list.tasks[0].id })).log).toBe("sample task")
  expect(await call("get_task", { id: "s000" })).toBe("No such task.")
  expect(await call("submit_task", { name: "Probe", code: "print(1)" })).toContain("Connect a platform first")
  await page.goto("/settings/platforms")
  await expect(page.getByRole("listitem").filter({ hasText: "Claude Code" })).toContainText("0 tasks shipped")
})
