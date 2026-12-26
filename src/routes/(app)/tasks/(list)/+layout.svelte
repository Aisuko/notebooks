<script lang="ts">
  import { onMount, tick, untrack } from "svelte"
  import { goto } from "$app/navigation"
  import { page } from "$app/state"
  import { api, type Connection } from "#lib/api"
  import { ICON } from "#lib/icons"
  import { PER_PAGE, VIEWS, type Detail, type Listing, type Sort, type View } from "#lib/shared"
  import Table from "#lib/Table.svelte"
  import TaskDetail from "#lib/TaskDetail.svelte"
  import { refreshNotes, toast, ui } from "#lib/ui.svelte"

  let { children } = $props()

  // The view lives in the address, so Back and reload keep it.
  const view = $derived.by((): View => {
    const p = page.url.searchParams
    return { filter: (p.get("filter") ?? "all") as View["filter"], by: p.get("by") ?? "all", q: p.get("q") ?? "", sort: (p.get("sort") ?? "sent") as Sort, dir: Number(p.get("dir") ?? -1), page: Number(p.get("page") ?? 1) }
  })
  const openId = $derived(page.params.id ?? null)
  let data = $state<Listing | null>(null)
  let detail_ = $state<Detail | null>(null)
  let connections = $state<Connection[] | null>(null)
  let failed = $state("")

  const DEFAULTS: View = { filter: "all", by: "all", q: "", sort: "sent", dir: -1, page: 1 }
  function href(id: string | null, change: Partial<View> = {}) {
    const v = { ...view, ...change }
    const p = new URLSearchParams(Object.entries(v).filter(([k, x]) => x !== DEFAULTS[k as keyof View]).map(([k, x]) => [k, String(x)]))
    return `/tasks${id ? `/${id}` : ""}${p.size ? `?${p}` : ""}`
  }
  // A change of filter, sender, search or order starts again at page 1.
  const show = (change: Partial<View>, id = openId) =>
    goto(href(id, { page: 1, ...change }), { reset: false, replace: "q" in change })

  let asked = 0
  /** `follow` moves to the page that holds the open task; only a fresh link to it does that. */
  async function load(follow = false) {
    const n = ++asked
    try {
      const id = openId
      const [list, task] = await Promise.all([api.tasks(view, follow ? id : null), id ? api.task(id) : null])
      if (n !== asked) return
      data = list
      detail_ = task
      failed = ""
      if (id && !task) return void goto(href(null), { replace: true })
      if (follow && list.page !== view.page) await goto(href(id, { page: list.page }), { replace: true, reset: false })
      if (task?.unread) { await api.read(task.id); await refreshNotes() }
    } catch (e) {
      if (n === asked) failed = e instanceof Error ? e.message : "Couldn't load the tasks."
    }
  }
  let lastId: string | null = null
  $effect(() => {
    void [view.filter, view.by, view.q, view.sort, view.dir, view.page]
    const id = openId
    untrack(() => {
      const follow = !!id && id !== lastId && !page.url.searchParams.has("page")
      lastId = id
      load(follow)
    })
  })
  // A task that finishes changes the bell; reload the table with it.
  $effect(() => { void ui.notes[0]?.id; untrack(() => data && load()) })
  onMount(() => {
    api.connections().then((c) => (connections = c))
    let n = 0
    // Often while something is unfinished, now and then otherwise, for tasks sent by AI tools.
    const poll = setInterval(() => { if (!document.hidden && (data?.counts.running || ++n % 5 === 0)) load() }, 4000)
    return () => clearInterval(poll)
  })

  async function act(run: () => Promise<unknown>) {
    try {
      await run()
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work. Try again.")
    }
    await Promise.all([load(), refreshNotes()])
  }
  async function turn(by: number) {
    await goto(href(null, { page: (data?.page ?? 1) + by }), { reset: false })
    await tick()
    document.querySelector(".cut")?.scrollIntoView({ block: "nearest" })
  }
  const edit = (id: string) => goto(`/tasks/new?from=${id}`)

  // "/" searches, the arrows walk the rows, Escape closes the open row.
  function keys(e: KeyboardEvent) {
    if (e.defaultPrevented) return
    const a = document.activeElement as HTMLElement | null
    if (e.key === "/" && a && !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) {
      e.preventDefault()
      document.getElementById("q")?.focus()
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && a && (a.id === "q" || a.closest(".go tr.row"))) {
      const links = [...document.querySelectorAll<HTMLElement>(".go tr.row td.n a")]
      const i = links.indexOf(a) + (e.key === "ArrowDown" ? 1 : -1)
      e.preventDefault()
      if (i < 0) document.getElementById("q")?.focus()
      else links[i]?.focus()
    } else if (e.key === "Escape" && openId) {
      const id = openId
      goto(href(null), { reset: false }).then(() => document.getElementById(`r-${id}`)?.focus())
    }
  }
</script>

<svelte:window onkeydown={keys} />

{#if connections && !connections.length && !ui.me?.preview}
  <div class="notice">
    <p><b>No platform connected yet.</b> Add an API token or MCP URL in Settings to ship new tasks.</p>
    <a class="btn" href="/settings/platforms">Open Settings</a>
  </div>
{/if}
{#if failed}<p class="err" role="alert">{failed}</p>{/if}

{#if data && !data.all}
  <div class="sheet"><div class="none"><p style="margin-bottom:1rem">No tasks yet. Ship the first one and it shows up here.</p><a class="btn" href="/tasks/new">New task</a></div></div>
{:else if data}
  <div class="cut">
    <div class="chips">
      {#each VIEWS as [key, label] (key)}
        <button id="f-{key}" aria-pressed={view.filter === key} onclick={() => show({ filter: key }, null)}>{label}<i>{data.counts[key]}</i></button>
      {/each}
    </div>
    <label class="bywrap">Sent by
      <select class="by" id="by" value={view.by} onchange={(e) => show({ by: e.currentTarget.value }, null)}>
        <option value="all">Anyone</option>
        {#each data.senders as s (s)}<option value={s}>{s}</option>{/each}
      </select>
    </label>
    <div class="find">
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      {@html ICON.find}<label class="sr" for="q">Find a task</label>
      <input id="q" type="search" placeholder="Find a task" autocomplete="off" value={view.q} oninput={(e) => show({ q: e.currentTarget.value }, null)} />
    </div>
  </div>
  <Table
    groups={data.groups} platforms={data.platforms} now={ui.now} {openId} sort={view.sort} dir={view.dir}
    empty={view.q ? `No task matches “${view.q}”.` : "Nothing here right now."}
    href={(id) => href(id)}
    onrow={(id) => goto(href(openId === id ? null : id), { reset: false })}
    onsort={(k) => show({ sort: k, dir: view.sort === k ? -view.dir : /took|end/.test(k) ? -1 : 1 }, null)}
    onclear={(id) => act(() => api.clear(id))}
    onclearDone={() => act(() => api.clearDone(view))}
    onfix={edit}
  >
    {#snippet detail(t)}
      {#if detail_?.id === t.id}
        {#key t.id}<TaskDetail task={detail_} now={ui.now} onedit={() => edit(t.id)} onstop={() => act(() => api.stop(t.id))} />{/key}
      {:else}<p class="note">Loading…</p>{/if}
    {/snippet}
  </Table>
  {#if data.pages > 1}
    <nav class="pager" aria-label="Pages">
      <span>{(data.page - 1) * PER_PAGE + 1} to {Math.min(data.page * PER_PAGE, data.total)} of {data.total}</span>
      <button class="lnk" id="pg-prev" disabled={data.page === 1} onclick={() => turn(-1)}>Previous</button>
      <span>Page {data.page} of {data.pages}</span>
      <button class="lnk" id="pg-next" disabled={data.page === data.pages} onclick={() => turn(1)}>Next</button>
    </nav>
  {/if}
{/if}
{@render children()}
