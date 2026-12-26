// Types and words used by both the Worker and the pages.
export type Status = "queued" | "running" | "done" | "failed" | "stopped"
export const WORD: Record<Status, string> = { queued: "Waiting", running: "Running", done: "Finished", failed: "Failed", stopped: "Stopped" }
export const MACHINES = ["GPU", "CPU", "TPU"] as const
export type Machine = (typeof MACHINES)[number]
export const PER_PAGE = 25
export const VIEWS = [["all", "All"], ["need", "Needs a look"], ["running", "In progress"], ["done", "Finished"], ["failed", "Failed"]] as const
export type Filter = (typeof VIEWS)[number][0]
export const SORTS = ["sent", "name", "status", "from", "platform", "took", "end", "line"] as const
export type Sort = (typeof SORTS)[number]
export type View = { filter: Filter; by: string; q: string; sort: Sort; dir: number; page: number }

export type Task = {
  id: string; name: string; what: string; code: string; machine: Machine; from: string; platform: string
  status: Status; sent: number; start: number | null; end: number | null
  line: string; figures: [string, string][]; fix: string; unread: boolean; need: boolean; stopping: boolean
}
export type Detail = Task & { log: string; files: { name: string; bytes: number | null }[]; events: { type: string; at: number; detail: string }[] }
export type Group = { name: string; count: number; canClear: boolean; tasks: Task[] }
export type Listing = {
  groups: Group[]; total: number; page: number; pages: number; all: number; platforms: number
  counts: Record<Filter, number>; senders: string[]
}
