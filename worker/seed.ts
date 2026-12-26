// Sample tasks for preview guests only, so every screen can be tried. They never reach a platform.
import type { DB } from "./env"

const MIN = 60_000, HR = 3_600_000
/* name, what, machine, status, hours since sent, minutes run, result line, sent by, fix */
const SAMPLES = [
  ["Fine-tune OpenELM 270M", "Teach a small language model to write paper abstracts, using LoRA.", "GPU", "running", 0.8, 0, "", "Claude Code", ""],
  ["Score answers for fairness", "Compare how the model answers when only the name in the question changes.", "GPU", "queued", 0.05, 0, "", "Claude Code", ""],
  ["Find topics in 20,000 abstracts", "Group research abstracts by theme with BERTopic and name each group.", "GPU", "done", 9.2, 90, "Found 48 topics, 9% of abstracts fit none", "You", ""],
  ["Transcribe the interview audio", "Turn 40 recorded interviews into text with Whisper large.", "GPU", "failed", 13, 18, "CUDA out of memory: tried to allocate 2.50 GiB", "Cursor", "The GPU ran out of memory. Lower the batch size or use a smaller model, then run it again."],
  ["Shrink Phi-2 to 4-bit", "Quantize Phi-2 so it runs on a laptop, then check how much quality it lost.", "GPU", "done", 17.5, 78, "3.3 times smaller, nearly the same quality", "You", ""],
  ["Clean the house price table", "Fill the gaps, fix the types and drop repeated rows.", "CPU", "done", 21, 4, "Kept 1,418 of 1,460 rows", "Claude Code", ""],
  ["Translate the survey answers", "Translate 3,100 free-text answers into English.", "GPU", "done", 46, 37, "Translated 3,100 answers from 6 languages", "Cursor", ""],
] as const

export async function seed(db: DB, userId: number, now = Date.now()) {
  const add = async (i: number, s: (typeof SAMPLES)[number], name: string, hours: number, cleared: boolean) => {
    const [, what, machine, status, , run, line, from, fix] = s
    const sent = now - hours * HR
    const start = status === "queued" ? null : sent + 3 * MIN
    const end = run ? sent + (3 + run) * MIN : null
    const id = `s${Math.abs(userId).toString(36)}${i.toString(36)}`
    await db.prepare("INSERT OR IGNORE INTO tasks (id, user_id, name, what, code, machine, sent_by, platform, status, provider_ref, sent_at, started_at, ended_at, result_line, error, log, read_at, cleared_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'Kaggle', ?8, 'demo', ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?15)")
      .bind(id, userId, name, what, 'print("sample task")', machine, from, status, sent, start, end, line, fix, end ? "sample task" : "", cleared ? end : null).run()
  }
  for (const [i, s] of SAMPLES.entries()) await add(i, s, s[0], s[4], false)
  const done = SAMPLES.filter((s) => s[3] === "done")
  for (let i = 0; i < 28; i++) await add(i + SAMPLES.length, done[i % done.length], `${done[i % done.length][0]}, run ${i + 2}`, 96 + i * 7, true)
}
