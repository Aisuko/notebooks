<script lang="ts">
  import { onMount } from "svelte"
  import { page } from "$app/state"
  import { api, type Connection } from "#lib/api"

  const mcp = `${page.url.origin}/mcp`
  const command = `claude mcp add --transport http notebooks ${mcp}`
  let kaggle = $state<Connection | null>(null)
  let loaded = $state(false)
  let token = $state("")
  let url = $state("https://www.kaggle.com/mcp")
  let error = $state("")
  let saving = $state(false)
  let copied = $state("")
  let clients = $state<{ name: string; tasks: number }[]>([])

  async function load() {
    kaggle = (await api.connections())[0] ?? null
    if (kaggle) url = kaggle.url
    loaded = true
  }
  onMount(() => {
    load()
    api.clients().then((c) => (clients = c))
  })
  async function save(e: SubmitEvent) {
    e.preventDefault()
    if (!token.trim() && !kaggle) {
      error = "Add a token so Notebooks can reach Kaggle."
      return document.getElementById("tok")?.focus()
    }
    saving = true
    try {
      await api.connect(token.trim(), url.trim())
      token = ""
      error = ""
      await load()
    } catch (x) {
      error = x instanceof Error ? x.message : "That didn't work. Try again."
    }
    saving = false
  }
  async function copy(id: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      copied = id
      setTimeout(() => (copied = ""), 1600)
    } catch {
      ;(document.getElementById(id) as HTMLInputElement).select()
    }
  }
</script>

<h2>Platforms you ship to</h2>
<p>Notebooks sends your tasks here and brings the results back.</p>
<div class="plat">
  <div class="t"><h3>Kaggle</h3><b>{kaggle ? "Connected" : loaded ? "Not connected" : ""}</b></div>
  <form onsubmit={save} novalidate>
    <div class="f">
      <label for="tok">API token</label>
      <input class="in" id="tok" type="password" autocomplete="off" placeholder={kaggle ? `Saved, ends in ${kaggle.last2}` : "Paste your token"} bind:value={token} />
      <small>Create one on Kaggle under Settings, then Generate New Token. It begins with KGAT.</small>
    </div>
    <div class="f"><label for="mcp">MCP URL</label><input class="in" id="mcp" type="url" bind:value={url} /><small>Notebooks ships tasks and collects results through this address.</small></div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    <div class="acts">
      <button class="btn" disabled={saving}>{saving ? "Checking…" : kaggle ? "Save changes" : "Connect Kaggle"}</button>
      {#if kaggle}<button type="button" class="btn quiet" onclick={async () => { await api.disconnect(); url = "https://www.kaggle.com/mcp"; await load() }}>Disconnect</button>{/if}
    </div>
  </form>
</div>
<h2>AI tools that work with Notebooks</h2>
<p>Notebooks is an MCP server too. Connect an AI tool and it can ship tasks, check on them and read the results, all in your table.</p>
<div class="plat">
  {#each [["nbmcp", "Your Notebooks MCP URL", mcp], ["nbcmd", "Add it to Claude Code", command]] as [id, label, value] (id)}
    <div class="f"><label for={id}>{label}</label><div class="cp"><input class="in code" {id} readonly {value} /><button type="button" class="btn quiet" onclick={() => copy(id, value)}>{copied === id ? "Copied" : "Copy"}</button></div></div>
  {/each}
  <ul class="files">{#each clients as c (c.name)}<li><b>{c.name}</b><span>{c.tasks} {c.tasks === 1 ? "task" : "tasks"} shipped</span></li>{/each}</ul>
</div>
