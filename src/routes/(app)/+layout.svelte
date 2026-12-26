<script lang="ts">
  import { onMount } from "svelte"
  import { afterNavigate } from "$app/navigation"
  import { page } from "$app/state"
  import { api } from "#lib/api"
  import { at } from "#lib/format"
  import { ICON, LOGO } from "#lib/icons"
  import { WORD } from "#lib/shared"
  import { refreshNotes, ui } from "#lib/ui.svelte"

  let { children } = $props()
  let pop = $state<"bell" | "me" | null>(null)
  const path = $derived(page.url.pathname)
  const title = $derived(path === "/tasks/new" ? "New task" : path.startsWith("/settings") ? "Settings" : "Tasks")
  const name = $derived(ui.me?.name || ui.me?.login || "")
  const when = (t: number) => at(t).replace(/^[TY]/, (c) => c.toLowerCase()).replace(" ", " at ")

  afterNavigate(() => (pop = null))
  onMount(() => {
    api.me().then((me) => (ui.me = me))
    const notes = () => { if (!document.hidden) refreshNotes().catch(() => {}) }
    notes()
    const poll = setInterval(notes, 8000)
    const tick = setInterval(() => (ui.now = Date.now()), 1000)
    return () => { clearInterval(poll); clearInterval(tick) }
  })
  function escape(e: KeyboardEvent) {
    if (e.key !== "Escape" || !pop) return
    const id = pop
    pop = null
    document.getElementById(id)?.focus()
    e.preventDefault()
  }
</script>

<svelte:head><title>{title} - Notebooks</title></svelte:head>
<svelte:window onkeydowncapture={escape} onclick={(e) => { if (pop && !(e.target as Element).closest(".pop")) pop = null }} />

<div class="shell">
  <aside class="tool">
    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
    <a class="logo" href="/tasks" aria-label="Notebooks, all tasks">{@html LOGO}<span>Notebooks</span></a>
    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
    <a class="btn" href="/tasks/new" aria-label="New task" title="New task">{@html ICON.plus}</a>
    <nav aria-label="Main">
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <a href="/tasks" aria-current={path.startsWith("/tasks") ? "page" : undefined}>{@html ICON.list}<span>Tasks</span></a>
    </nav>
  </aside>
  <div class="work">
    <header class="top">
      <h1>{title}</h1>
      <div class="pop">
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        <button class="ico" id="bell" aria-expanded={pop === "bell"} aria-label="Notifications, {ui.unread} new" onclick={() => (pop = pop === "bell" ? null : "bell")}>{@html ICON.bell}{#if ui.unread}<span class="dot">{ui.unread}</span>{/if}</button>
        {#if pop === "bell"}
          <div class="menu">
            <h2>Notifications</h2>
            {#each ui.notes as n (n.id)}
              <a href="/tasks/{n.id}" class:new={n.unread}><b>{n.name}</b><small>{WORD[n.status]} {when(n.end)}</small></a>
            {:else}
              <p class="note" style="padding:.6rem">When a task finishes, it shows up here with the time.</p>
            {/each}
          </div>
        {/if}
      </div>
      <div class="pop acct">
        <button id="me" aria-expanded={pop === "me"} aria-label="Your profile, {name}" onclick={() => (pop = pop === "me" ? null : "me")}>
          <span class="ava">{#if ui.me?.avatar}<img src={ui.me.avatar} alt="" width="30" height="30" />{/if}</span>
        </button>
        {#if pop === "me"}
          <div class="menu sm">
            <div class="who"><span class="ava">{#if ui.me?.avatar}<img src={ui.me.avatar} alt="" width="30" height="30" />{/if}</span><div><b>{name}</b><small>{ui.me?.login} on GitHub</small></div></div>
            <a href="/settings/platforms">Settings</a>
            <form class="out" method="post" action="/auth/logout"><button class="mi">Sign out</button></form>
          </div>
        {/if}
      </div>
    </header>
    <main class="body" id="main">{@render children()}</main>
  </div>
</div>
<div aria-live="polite">
  {#if ui.toast}
    <div class="toast">
      <div>{#if ui.toast.id}<b>{ui.toast.title}</b><span>{ui.toast.text}</span>{:else}{ui.toast.title}{/if}</div>
      {#if ui.toast.id}<a href="/tasks/{ui.toast.id}" onclick={() => (ui.toast = null)}>See result</a>{/if}
    </div>
  {/if}
</div>
