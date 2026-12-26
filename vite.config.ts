// Pages are built into build/ (adapter-static). The signed-in screens share one shell, app.html, which the
// Worker serves after checking the user (worker/index.ts).
import adapter from "@sveltejs/adapter-static"
import { sveltekit } from "@sveltejs/kit/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter({ fallback: "app.html", strict: true }), inlineStyleThreshold: Infinity })],
})
