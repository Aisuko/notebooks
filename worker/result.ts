// Turns a run's raw output into the Result column, the figures and the log that are kept.
import type { Output } from "./provider"

export const LOG_LIMIT = 200_000
export const RESULT_FILE = "notebooks-result.json"
export const RESULT_LIMIT = 20_000

/** Drops the lines Kaggle's own notebook conversion adds after the code has run. */
export function cleanLog(log: Output["log"]) {
  const lines = log.map((l) => l.text).join("").split("\n")
  const kept: string[] = []
  for (let i = 0; i < lines.length; i++) {
    if (/\/dist-packages\/(mistune|nbconvert)\S*: SyntaxWarning/.test(lines[i])) { i++; continue }
    if (/^\[NbConvertApp\]/.test(lines[i])) continue
    kept.push(lines[i])
  }
  const text = kept.join("\n").trimEnd()
  return text.length > LOG_LIMIT ? `… earlier lines left out\n${text.slice(-LOG_LIMIT)}` : text
}

export function errorLine(log: string) {
  const lines = log.split("\n").map((l) => l.trim()).filter(Boolean)
  const found = [...lines].reverse().find((l) => /^[\w.]*(Error|Exception|Interrupt)\b|out of memory/i.test(l))
  return (found ?? lines.at(-1) ?? "The run failed without a message.").slice(0, 200)
}

/** Advice only for errors that are recognised for certain. */
export function fixFor(log: string) {
  if (/CUDA out of memory|OutOfMemoryError/.test(log)) return "The GPU ran out of memory. Lower the batch size or use a smaller model, then run it again."
  if (/FileNotFoundError/.test(log)) return "A file the code reads was not found. Check its path, then run it again."
  return ""
}

/** The result file is written by the task, so nothing in it is trusted. */
export function readResult(raw: string | null): { summary: string; figures: [string, string][] } | null {
  if (!raw || raw.length > RESULT_LIMIT) return null
  try {
    const r = JSON.parse(raw) as { summary?: unknown; figures?: unknown }
    const s = (v: unknown, n: number) => (typeof v === "string" || typeof v === "number" ? String(v).slice(0, n) : "")
    const figures = (Array.isArray(r.figures) ? r.figures : []).filter((f): f is unknown[] => Array.isArray(f)).slice(0, 6)
      .map((f) => [s(f[0], 40), s(f[1], 40)] as [string, string]).filter(([k, v]) => k && v)
    const summary = s(r.summary, 200)
    return summary || figures.length ? { summary, figures } : null
  } catch {
    return null
  }
}
