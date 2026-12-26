// Downloads: the file is fetched from the platform for its owner and served as an attachment.
import type { Env, User } from "./env"
import { isKaggleFile } from "./kaggle"
import type { Ref } from "./provider"
import { deps } from "./run"
import { row } from "./tasks"

export async function download(url: URL, env: Env, user: User) {
  const [, , id, ...rest] = url.pathname.split("/")
  let name: string
  try {
    name = decodeURIComponent(rest.join("/"))
  } catch {
    return new Response("Not found", { status: 404 })
  }
  const t = await row(env.DB, user.id, id)
  const known = t && (await env.DB.prepare("SELECT 1 AS n FROM files WHERE task_id = ?1 AND name = ?2").bind(id, name).first())
  if (!t || !known) return new Response("Not found", { status: 404 })
  const provider = t.provider_ref?.startsWith("{") ? await deps.provider(env, user.id, t.platform) : null
  if (!provider) return new Response("This file is not available.", { status: 404 })
  const file = await provider.outputs(JSON.parse(t.provider_ref!) as Ref).then((o) => o.files.find((f) => f.name === name), () => undefined)
  const res = file && isKaggleFile(file.url) ? await fetch(file.url) : null
  if (!res?.ok) return new Response("The platform could not send this file. Try again.", { status: 502 })
  const base = name.split("/").at(-1)!
  return new Response(res.body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${base.replace(/[^\w.\- ]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(base)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
}
