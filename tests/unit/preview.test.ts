import { createYoga } from "graphql-yoga"
import { expect, it } from "vitest"
import { schema, type Ctx } from "../../worker/schema"
import { env } from "./db"

it("a preview can't connect a platform", async () => {
  const yoga = createYoga<Ctx>({ schema, logging: false, maskedErrors: false }) // the test loads graphql twice, which defeats masking
  const res = await yoga.fetch(
    new Request("https://x/graphql", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: 'mutation { connect(platform: "Kaggle", token: "t", url: "https://www.kaggle.com/mcp") }' }) }),
    { env: env({ PREVIEW: "1", SAMPLE_ONLY: "1" }), user: { id: -1, login: "guest" } },
  )
  const r = (await res.json()) as { errors?: { message: string }[] }
  expect(r.errors?.[0].message).toContain("sample data")
})
