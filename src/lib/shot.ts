// The homepage's picture of the table. Fixed sample content that never reads real data.
import type { Status, Task } from "./shared"

const HR = 3_600_000, MIN = 60_000
/* name, sent by, platform, machine, status, hours since sent, minutes waiting, minutes run, result */
const ROWS: [string, string, string, Task["machine"], Status, number, number, number, string][] = [
  ["Fine-tune OpenELM 270M", "Claude Code", "Kaggle", "GPU", "running", 0.8, 3, 0, ""],
  ["Embed the paper library", "Cursor", "Hugging Face", "GPU", "running", 1.6, 4, 0, ""],
  ["Score answers for fairness", "Codex", "Your server", "GPU", "queued", 0.05, 0, 0, ""],
  ["Find topics in 20,000 abstracts", "Claude Code", "Kaggle", "GPU", "done", 9.2, 6, 90, "Found 48 topics, 9% of abstracts fit none"],
  ["Transcribe the interview audio", "Cursor", "Hugging Face", "GPU", "failed", 13, 6, 18, "Ran out of memory on the first batch"],
  ["Shrink Phi-2 to 4-bit", "You", "Your server", "GPU", "done", 17.5, 12, 78, "3.3 times smaller, nearly the same quality"],
  ["Clean the house price table", "Codex", "Kaggle", "CPU", "done", 21, 1, 4, "Kept 1,418 of 1,460 rows"],
]

export const samples = (now: number): Task[] =>
  ROWS.map(([name, from, platform, machine, status, h, w, m, line], i) => {
    const sent = now - h * HR, start = status === "queued" ? null : sent + w * MIN
    return { id: `shot${i}`, name, what: "", code: "", machine, from, platform, status, sent, start, end: m ? start! + m * MIN : null, line, figures: [], fix: "", unread: false, need: false, stopping: false }
  })
