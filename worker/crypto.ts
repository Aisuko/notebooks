// Platform tokens are stored as AES-GCM `iv.ciphertext`, keyed by a Worker secret.
import type { Env } from "./env"

const enc = new TextEncoder()
const to64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
const from64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function key(env: Env) {
  const secret = env.ENCRYPTION_KEY || (env.PREVIEW ? "preview-guests-only" : "")
  if (!secret) throw new Error("ENCRYPTION_KEY is not set.")
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode(secret)), "AES-GCM", false, ["encrypt", "decrypt"])
}
export async function seal(env: Env, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const out = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(env), enc.encode(text))
  return `${to64(iv)}.${to64(new Uint8Array(out))}`
}
export async function open(env: Env, sealed: string) {
  const [iv, data] = sealed.split(".")
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: from64(iv) }, await key(env), from64(data)))
}
