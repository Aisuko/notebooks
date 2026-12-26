// GraphQL for the browser. Every resolver is scoped to the signed-in user.
import { createSchema } from "graphql-yoga"
import { GraphQLError } from "graphql"
import { seal } from "./crypto"
import type { Env, User } from "./env"
import { checkUrl, kaggle } from "./kaggle"
import { PlatformError, Unreachable } from "./provider"
import { stop, submit, sync } from "./run"
import { clear, clearDone, detail, list, markRead, notifications, Refused } from "./tasks"
import type { View } from "../src/lib/shared"

export type Ctx = { env: Env; user: User | null }

const fail = (message: string, code: string) => new GraphQLError(message, { extensions: { code } })
const need = (c: Ctx) => {
  if (!c.user) throw fail("Sign in first.", "UNAUTHENTICATED")
  return c.user
}
/** Turns refusals into messages the page can show. */
async function said<T>(run: () => Promise<T>) {
  try {
    return await run()
  } catch (e) {
    if (e instanceof Refused || e instanceof PlatformError || e instanceof Unreachable) throw fail(e.message, "REFUSED")
    throw e
  }
}

export const schema = createSchema<Ctx>({
  typeDefs: /* GraphQL */ `
    scalar JSON
    type Me { login: String!, name: String, avatar: String, preview: Boolean! }
    type Connection { platform: String!, url: String!, last2: String!, status: String! }
    input ViewInput { filter: String, by: String, q: String, sort: String, dir: Int, page: Int }
    input TaskInput { name: String!, what: String, code: String!, machine: String, "The task this one was made from." from: String }
    type Query {
      me: Me
      tasks(view: ViewInput, open: String): JSON!
      task(id: String!): JSON
      notifications: JSON!
      connections: [Connection!]!
      clients: JSON!
    }
    type Mutation {
      send(input: TaskInput!): String!
      stop(id: String!): Boolean!
      read(id: String!): Boolean!
      clear(id: String!): Boolean!
      clearDone(view: ViewInput): Boolean!
      connect(platform: String!, token: String, url: String!): Boolean!
      disconnect(platform: String!): Boolean!
    }
  `,
  resolvers: {
    Query: {
      me: async (_: unknown, __: unknown, c: Ctx) => {
        if (!c.user) return null
        const u = await c.env.DB.prepare("SELECT login, name, avatar FROM users WHERE id = ?1").bind(c.user.id).first<{ login: string; name: string | null; avatar: string | null }>()
        return u && { ...u, preview: !!c.env.PREVIEW }
      },
      tasks: async (_: unknown, a: { view?: Partial<View>; open?: string }, c: Ctx) => {
        const user = need(c)
        await sync(c.env, user.id)
        return list(c.env.DB, user.id, a.view ?? {}, a.open)
      },
      task: (_: unknown, a: { id: string }, c: Ctx) => detail(c.env.DB, need(c).id, a.id),
      notifications: (_: unknown, __: unknown, c: Ctx) => notifications(c.env.DB, need(c).id),
      connections: async (_: unknown, __: unknown, c: Ctx) =>
        (await c.env.DB.prepare("SELECT platform, mcp_url AS url, last2, status FROM connections WHERE user_id = ?1").bind(need(c).id).all()).results,
      clients: async (_: unknown, __: unknown, c: Ctx) =>
        (await c.env.DB.prepare("SELECT c.name, (SELECT COUNT(*) FROM tasks t WHERE t.user_id = c.user_id AND t.sent_by = c.name) AS tasks FROM mcp_clients c WHERE c.user_id = ?1 ORDER BY c.name").bind(need(c).id).all()).results,
    },
    Mutation: {
      send: (_: unknown, a: { input: Record<string, unknown> }, c: Ctx) => said(() => submit(c.env, need(c).id, a.input, "You")),
      stop: async (_: unknown, a: { id: string }, c: Ctx) => {
        await said(() => stop(c.env, need(c).id, a.id))
        return true
      },
      read: async (_: unknown, a: { id: string }, c: Ctx) => (await markRead(c.env.DB, need(c).id, a.id), true),
      clear: async (_: unknown, a: { id: string }, c: Ctx) => (await clear(c.env.DB, need(c).id, a.id), true),
      clearDone: async (_: unknown, a: { view?: Partial<View> }, c: Ctx) => (await clearDone(c.env.DB, need(c).id, a.view ?? {}), true),
      connect: (_: unknown, a: { platform: string; token?: string; url: string }, c: Ctx) =>
        said(async () => {
          const user = need(c)
          if (c.env.SAMPLE_ONLY) throw new Refused("This preview only shows sample data, so it can't connect a platform.")
          if (a.platform !== "Kaggle") throw new Refused("That platform is not supported.")
          const url = checkUrl(a.url.trim())
          const token = a.token?.trim()
          if (!token) {
            const r = await c.env.DB.prepare("UPDATE connections SET mcp_url = ?3 WHERE user_id = ?1 AND platform = ?2").bind(user.id, a.platform, url).run()
            if (!r.meta.changes) throw new Refused("Add a token so Notebooks can reach Kaggle.")
            return true
          }
          if (token.length > 500) throw new Refused("That does not look like a token.")
          await kaggle(token, url).check()
          await c.env.DB.prepare("INSERT INTO connections (user_id, platform, mcp_url, token, last2) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (user_id, platform) DO UPDATE SET mcp_url = ?3, token = ?4, last2 = ?5, status = 'ok'")
            .bind(user.id, a.platform, url, await seal(c.env, token), token.slice(-2)).run()
          return true
        }),
      disconnect: async (_: unknown, a: { platform: string }, c: Ctx) =>
        (await c.env.DB.prepare("DELETE FROM connections WHERE user_id = ?1 AND platform = ?2").bind(need(c).id, a.platform).run(), true),
    },
  },
})
