// State shared by the signed-in screens: the person, the toast, the bell and the clock.
import { api, type Me, type Note } from "./api"
import { clock } from "./format"
import { WORD } from "./shared"

export const ui = $state({
  me: null as Me | null,
  now: Date.now(),
  unread: 0,
  notes: [] as Note[],
  toast: null as null | { title: string; text: string; id?: string },
})
let timer: ReturnType<typeof setTimeout>
export function toast(title: string, text = "", id?: string, ms = 4000) {
  ui.toast = { title, text, id }
  clearTimeout(timer)
  timer = setTimeout(() => (ui.toast = null), ms)
}
// Only compared, never drawn, so a plain Set will do.
/* eslint-disable svelte/prefer-svelte-reactivity */
let seen: Set<string> | null = null
/** Reloads the bell, and says so when a task has finished since the last look. */
export async function refreshNotes() {
  const n = await api.notifications()
  ui.unread = n.unread
  ui.notes = n.latest
  const fresh = seen && n.latest.find((x) => x.unread && !seen!.has(x.id))
  if (fresh) toast(fresh.name, `${WORD[fresh.status]} at ${clock(fresh.end)}`, fresh.id, 9000)
  seen = new Set([...(seen ?? []), ...n.latest.map((x) => x.id)])
}
