<script lang="ts">
  import type { Snippet } from "svelte"
  import Status from "./Status.svelte"
  import { at, clock, span } from "./format"
  import { ICON } from "./icons"
  import type { Group, Sort, Task } from "./shared"

  type Props = {
    groups: Group[]
    platforms: number
    /** The picture of the table on the homepage, with nothing to press. */
    still?: boolean
    now: number
    openId?: string | null
    sort?: Sort
    dir?: number
    empty?: string
    /** The address of a row, or of the list when the row is open. */
    href?: (id: string | null) => string
    onrow?: (id: string) => void
    onsort?: (sort: Sort) => void
    onclear?: (id: string) => void
    onfix?: (id: string) => void
    onclearDone?: () => void
    detail?: Snippet<[Task]>
  }
  let { groups, platforms, still = false, now, openId = null, sort = "sent", dir = -1, empty = "", href = () => "", onrow, onsort, onclear, onfix, onclearDone, detail }: Props = $props()

  const ALL: [string, Sort, string][] = [["n", "name", "Task"], ["c-s", "status", "Status"], ["c-from", "from", "Sent by"], ["c-p", "platform", "Platform"], ["c-took", "took", "Took"], ["c-end", "end", "When"], ["r c-r", "line", "Result"]]
  // The Platform column only appears once tasks use more than one platform.
  let cols = $derived(ALL.filter((c) => c[1] !== "platform" || platforms > 1))
  let span_ = $derived(cols.length + (still ? 0 : 1))
  // One keyed list, so a task that changes group is moved rather than drawn again.
  type Item = { key: string; group?: Group; task?: Task; open?: boolean }
  let items = $derived(groups.flatMap((g): Item[] => [
    ...(g.name ? [{ key: `g:${g.name}`, group: g }] : []),
    ...g.tasks.flatMap((t) => [{ key: t.id, task: t }, ...(openId === t.id ? [{ key: `o:${t.id}`, task: t, open: true }] : [])]),
  ]))
  // Moving a row takes the focus with it away; put it back.
  $effect.pre(() => {
    void items
    const id = document.activeElement?.id
    if (id) queueMicrotask(() => { if (document.activeElement === document.body) document.getElementById(id)?.focus({ preventScroll: true }) })
  })
  const when = (t: Task) => (t.end ? at(t.end) : t.start ? `Started ${clock(t.start)}` : `Sent ${clock(t.sent)}`)
  function click(e: MouseEvent, id: string) {
    if ((e.target as Element).closest("a,button") || getSelection()?.toString()) return
    onrow?.(id)
  }
</script>

<div class="sheet" class:go={!still}>
  <table>
    <thead>
      <tr>
        {#each cols as [cls, key, label] (key)}
          <th scope="col" class={cls.replace(/^r /, "")} aria-sort={!still && sort === key ? (dir > 0 ? "ascending" : "descending") : undefined}>
            {#if still}<span>{label}</span>{:else}
              <!-- eslint-disable-next-line svelte/no-at-html-tags -->
              <button id="s-{key}" onclick={() => onsort?.(key)}>{label}{#if sort === key}{@html dir > 0 ? ICON.up : ICON.down}{/if}</button>
            {/if}
          </th>
        {/each}
        {#if !still}<th class="c-act"><span class="sr">Actions</span></th>{/if}
      </tr>
    </thead>
    <tbody>
      {#each items as item (item.key)}
        {#if item.group}
          <tr class="grp">
            <th colspan={span_} scope="rowgroup">
              <span>{item.group.name} <i>{item.group.count}</i>{#if item.group.canClear}<button class="lnk" onclick={() => onclearDone?.()}>Clear finished</button>{/if}</span>
            </th>
          </tr>
        {:else if item.open}
          <tr class="open"><td colspan={span_}>{@render detail?.(item.task!)}</td></tr>
        {:else}
          {@const t = item.task!}
          <tr class="row" class:new={t.unread} class:wait={!t.end} class:on={openId === t.id} onclick={still ? undefined : (e) => click(e, t.id)}>
            <td class="n">{#if still}{t.name}{:else}<a href={href(openId === t.id ? null : t.id)} id="r-{t.id}" aria-expanded={openId === t.id} data-sveltekit-reset="false">{t.name}</a>{/if}</td>
            <td class="c-s"><Status status={t.status} /></td>
            <td class="c-from">{t.from}</td>
            {#if platforms > 1}<td class="c-p">{t.platform}</td>{/if}
            <td class="c-took">{t.start ? span((t.end ?? now) - t.start) : ""}</td>
            <td class="c-end">{when(t)}</td>
            <td class="r c-r" title={t.end ? t.line : undefined}>{t.end ? t.line : t.status === "running" ? `Still running on a ${t.machine}` : "Waiting for a machine"}</td>
            {#if !still}
              <td class="c-act">{#if t.need}{#if t.status === "failed"}<button class="lnk" aria-label="Fix {t.name}" onclick={() => onfix?.(t.id)}>Fix</button>{/if}<button class="lnk" id="c-{t.id}" aria-label="Clear {t.name}" onclick={() => onclear?.(t.id)}>Clear</button>{/if}</td>
            {/if}
          </tr>
        {/if}
      {/each}
    </tbody>
  </table>
  {#if !groups.length}<p class="none">{empty}</p>{/if}
</div>
