export const clock = (t: number) => new Date(t).toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit", hour12: false })
export function day(t: number, now = Date.now()) {
  const k = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5)
  return k === 0 ? "Today" : k === 1 ? "Yesterday" : new Date(t).toLocaleDateString("en-AU", { day: "numeric", month: "short" })
}
export const at = (t: number) => `${day(t)} ${clock(t)}`
export function span(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} sec`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
export function size(bytes: number | null) {
  if (bytes === null) return ""
  if (bytes < 1000) return `${bytes} B`
  const units = ["KB", "MB", "GB"]
  let n = bytes / 1000, i = 0
  while (n >= 1000 && i < 2) { n /= 1000; i++ }
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`
}
