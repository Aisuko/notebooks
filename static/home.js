// The homepage's only script: the split-flap board, plain JavaScript so the page needs no framework.
// It builds and turns its own cells.
const board = document.querySelector(".board"), [big, rowsEl] = board.children

// A page restored by Back is reloaded, so the Worker can send a signed-in person to their tasks.
addEventListener("pageshow", (e) => { if (e.persisted) location.reload() })
// Follow the device while the theme is Auto.
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", (e) => {
  const saved = localStorage.getItem("nb-theme")
  const mode = saved === "light" || saved === "dark" ? saved : e.matches ? "dark" : "light"
  document.documentElement.dataset.mode = document.documentElement.style.colorScheme = mode
})

const calm = matchMedia("(prefers-reduced-motion:reduce)")
const ABC = " abcdefghijklmnopqrstuvwxyz0123456789"
const cells = new Map()
const timers = new Set()
const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f() }, ms); timers.add(t) }
let small = null, beat = 0

const cell = () => {
  const c = document.createElement("div")
  c.className = "c"
  c.innerHTML = '<b class="a"><i></i></b><b class="z"><i></i></b><b class="d"><i></i></b><b class="e"><i></i></b>'
  const [a, z, d, e] = c.querySelectorAll("i")
  cells.set(c, { a, z, d, e, ch: " ", job: 0 })
  return c
}
const line = (n) => {
  const r = document.createElement("div")
  r.className = "fr"
  r.style.setProperty("--n", String(n))
  for (let i = 0; i < n; i++) r.append(cell())
  return r
}
const DOWN = [{ visibility: "visible", transform: "none" }, { visibility: "visible", transform: "rotateX(-90deg)" }]
const UP = [{ visibility: "visible", transform: "rotateX(90deg)" }, { visibility: "visible", transform: "none" }]
function turn(c, to, left, job) {
  const s = cells.get(c)
  if (!s || s.job !== job) return
  const next = left ? ABC[1 + Math.floor(Math.random() * (ABC.length - 1))] : to
  s.a.textContent = next
  s.d.textContent = s.ch
  s.e.textContent = next
  s.d.parentElement.animate(DOWN, 75)
  s.e.parentElement.animate(UP, { duration: 75, delay: 75 })
  s.ch = next
  later(() => {
    if (s.job !== job) return
    s.z.textContent = next
    if (left) turn(c, to, left - 1, job)
  }, 155)
}
function put(row, text, delay = 0) {
  ;[...row.children].forEach((c, i) => {
    const s = cells.get(c), to = text[i] || " "
    if (s.want === to) return
    s.want = to
    const job = ++s.job
    if (calm.matches) { s.ch = to; s.a.textContent = s.z.textContent = to; return }
    later(() => turn(c, to, to === " " && s.ch === " " ? 0 : 2 + Math.floor(Math.random() * 3), job), delay + i * 28)
  })
}
const HEAD = ['Every task,', 'every platform,', 'one board.']
const WHO = { 'Fine-tune model': ['Claude Code', 'Kaggle'], 'Embed papers': ['Cursor', 'Hugging Face'], 'Score answers': ['Codex', 'Your server'], 'Find topics': ['Claude Code', 'Kaggle'], 'Sort X-rays': ['Cursor', 'Hugging Face'], 'Clean the prices': ['Codex', 'Kaggle'], 'Shrink Phi-2': ['Claude Code', 'Your server'], 'Translate survey': ['Cursor', 'Hugging Face'], 'Draw citations': ['Codex', 'Your server'] }
const NOW = [['Fine-tune model', 'Running'], ['Embed papers', 'Running'], ['Score answers', 'Waiting'], ['Find topics', 'Finished'], ['Sort X-rays', 'Finished']]
const TONE = { Running: 'y', Waiting: '', Finished: 'k', Failed: 'x' }
let list = []
const text = ([n, st]) => n.padEnd(17) + (small ? '' : WHO[n][0].padEnd(13) + WHO[n][1].padEnd(15)) + st
function rows(delay) { [...rowsEl.children].forEach((r, i) => { r.className = 'fr ' + TONE[list[i][1]]; put(r, text(list[i]), delay + i * 130) }) }
function lay() { const s = innerWidth < 700; if (s === small) return; small = s; cells.clear(); big.replaceChildren(...HEAD.map(() => line(15))); big.style.setProperty('--n', '15')
  rowsEl.replaceChildren(...NOW.map(() => line(s ? 25 : 53))); rowsEl.style.setProperty('--n', String(s ? 25 : 53))
  list = NOW.map(r => [...r]); HEAD.forEach((h, i) => put(big.children[i], h, i * 180)); rows(500) }
/* One thing changes at a time, the way a real board does. */
const MORE = ['Clean the prices', 'Shrink Phi-2', 'Translate survey', 'Draw citations', 'Fine-tune model', 'Score answers', 'Embed papers', 'Find topics', 'Sort X-rays']
function step() { if (document.hidden || calm.matches || scrollY > innerHeight) return; beat++
  const w = list.findIndex(r => r[1] === 'Waiting'), u = list.map(r => r[1]).lastIndexOf('Running')
  if (beat % 3 === 1 && u >= 0) list[u] = [list[u][0], 'Finished']; else if (beat % 3 === 2 && w >= 0) list[w] = [list[w][0], 'Running']
  else { const n = MORE.find(m => !list.some(r => r[0] === m)); list = [[n, 'Waiting'], ...list.slice(0, 4)]; MORE.push(MORE.splice(MORE.indexOf(n), 1)[0]) }
  rows(0) }

const timer = setInterval(step, 4200)
const resize = () => lay()
const tilt = (e) => {
  if (calm.matches) return
  const x = e.clientX / innerWidth, y = e.clientY / innerHeight
  board.style.setProperty("--mx", 12 + x * 80 + "%")
  board.style.setProperty("--rx", (x - 0.5) * 5 + "deg")
  board.style.setProperty("--ry", (0.5 - y) * 3 + "deg")
}
addEventListener("resize", resize)
addEventListener("pointermove", tilt)
lay()
