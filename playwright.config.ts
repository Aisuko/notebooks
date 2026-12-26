import { defineConfig, devices } from "@playwright/test"

// E2E tests against the built site served by `wrangler dev` with a local D1 (`pnpm test:e2e` builds first).
const PORT = 4274

export default defineConfig({
  testDir: "tests/worker",
  timeout: 90_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: `tests/worker/serve.sh ${PORT}`, url: `http://localhost:${PORT}/favicon.svg`, reuseExistingServer: false, timeout: 90_000 },
})
