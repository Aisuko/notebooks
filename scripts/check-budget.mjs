// Checks the built site against its size budget (gzipped bytes). Run after `pnpm build`.
import { readFileSync } from "node:fs"
import { gzipSync } from "node:zlib"

// The homepage is the public page; its JavaScript has to stay small.
const BUDGET = { "index.html": { js: 30_000, html: 20_000 }, "app.html": { js: 45_000, html: 20_000 } }
const gz = (path) => gzipSync(readFileSync(path)).length
const kb = (n) => `${(n / 1000).toFixed(1)} KB`
let failed = false
const report = (label, size, limit) => {
  failed ||= size > limit
  console.log(`${size > limit ? "OVER" : "ok  "} ${label.padEnd(20)} ${kb(size).padStart(9)} / ${kb(limit)}`)
}
for (const [name, budget] of Object.entries(BUDGET)) {
  const html = readFileSync(`build/${name}`, "utf8")
  const scripts = [...new Set([...html.matchAll(/(?:_app\/immutable\/[^"']+|home)\.js/g)].map((m) => m[0]))]
  report(`${name} JS`, scripts.reduce((sum, s) => sum + gz(`build/${s}`), 0), budget.js)
  report(`${name} HTML`, gz(`build/${name}`), budget.html)
}
if (failed) process.exit(1)
