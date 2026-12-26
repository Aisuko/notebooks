import type { Detail, Listing, Status, View } from "./shared"

export type Me = { login: string; name: string | null; avatar: string | null; preview: boolean }
export type Note = { id: string; name: string; status: Status; end: number; unread: boolean }
export type Connection = { platform: string; url: string; last2: string; status: string }

export async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch("/graphql", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) })
  const body = (await res.json()) as { data?: T; errors?: { message: string; extensions?: { code?: string } }[] }
  const error = body.errors?.[0]
  if (error) {
    // The session ended: sign in and come back to this page.
    if (error.extensions?.code === "UNAUTHENTICATED") location.assign(`/auth/login?next=${encodeURIComponent(location.pathname + location.search)}`)
    throw new Error(error.message)
  }
  return body.data as T
}
const act = (name: string, id: string) => gql(`mutation ($id: String!) { ${name}(id: $id) }`, { id })

export const api = {
  me: () => gql<{ me: Me | null }>("{ me { login name avatar preview } }").then((d) => d.me),
  tasks: (view: Partial<View>, open: string | null) => gql<{ tasks: Listing }>("query ($view: ViewInput, $open: String) { tasks(view: $view, open: $open) }", { view, open }).then((d) => d.tasks),
  task: (id: string) => gql<{ task: Detail | null }>("query ($id: String!) { task(id: $id) }", { id }).then((d) => d.task),
  notifications: () => gql<{ notifications: { unread: number; latest: Note[] } }>("{ notifications }").then((d) => d.notifications),
  connections: () => gql<{ connections: Connection[] }>("{ connections { platform url last2 status } }").then((d) => d.connections),
  clients: () => gql<{ clients: { name: string; tasks: number }[] }>("{ clients }").then((d) => d.clients),
  send: (input: Record<string, unknown>) => gql<{ send: string }>("mutation ($input: TaskInput!) { send(input: $input) }", { input }).then((d) => d.send),
  stop: (id: string) => act("stop", id),
  read: (id: string) => act("read", id),
  clear: (id: string) => act("clear", id),
  clearDone: (view: Partial<View>) => gql("mutation ($view: ViewInput) { clearDone(view: $view) }", { view }),
  connect: (token: string, url: string) => gql("mutation ($token: String, $url: String!) { connect(platform: \"Kaggle\", token: $token, url: $url) }", { token, url }),
  disconnect: () => gql("mutation { disconnect(platform: \"Kaggle\") }"),
}
