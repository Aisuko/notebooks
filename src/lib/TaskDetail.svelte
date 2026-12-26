<script lang="ts">
  import { clock, size, span } from "./format"
  import type { Detail } from "./shared"
  import { toast } from "./ui.svelte"

  let { task: t, now, onedit, onstop }: { task: Detail; now: number; onedit: () => void; onstop: () => Promise<void> } = $props()
  // Stopping takes two presses.
  let armed = $state(false)
  const sentBy = $derived(t.from === "You" ? "You" : `${t.from}, over MCP,`)
  const said = (type: string) =>
    type === "sent" ? `${sentBy} sent it to ${t.platform}` : type === "running" ? `Started on a ${t.machine}` : type === "done" ? "Finished, result collected" : type === "stopped" ? "Stopped by you" : "Failed, you were notified"
  // Sample tasks on previews have no recorded events.
  const events = $derived(t.events.length ? t.events : [
    { type: "sent", at: t.sent },
    ...(t.start ? [{ type: "running", at: t.start }] : []),
    ...(t.end ? [{ type: t.status, at: t.end }] : []),
  ])
  async function copy() {
    try {
      await navigator.clipboard.writeText(t.log)
      toast("Log copied")
    } catch {
      toast("Copying is blocked here. Select the log text instead.")
    }
  }
</script>

<div class="d wide">
  <div>
    <h3>Result</h3>
    <p class="res">{#if t.end}{t.line}{:else if t.start}Running for {span(now - t.start)}. You get a notification when it ends.{:else}Waiting for a machine{/if}</p>
    {#if t.end && t.fix}<p class="fix">{t.fix}</p>{/if}
    {#if t.end && t.figures.length}
      <dl class="figs">{#each t.figures as [k, v], i (i)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl>
    {/if}
    {#if t.end && t.files.length}
      <h3>Files</h3>
      <ul class="files">
        {#each t.files as f (f.name)}
          <li><b>{f.name}</b><span>{size(f.bytes)}</span><a class="lnk" href="/files/{t.id}/{encodeURIComponent(f.name)}" download aria-label="Download {f.name}">Download</a></li>
        {/each}
      </ul>
    {/if}
    <h3>What it does</h3>
    <p>{t.what}</p>
    <div class="acts">
      {#if t.end}
        <button class="btn" class:quiet={t.status !== "failed"} onclick={onedit}>Edit and run again</button>
      {:else if t.stopping}
        <button class="btn quiet" disabled>Stopping…</button>
      {:else}
        <button class="btn quiet" id="stop-{t.id}" onclick={async () => { if (!armed) { armed = true; return } armed = false; await onstop() }}>{armed ? "Press again to stop it" : "Stop task"}</button>
      {/if}
    </div>
  </div>
  <div>
    <h3>Timeline</h3>
    <ol class="ev">{#each events as e (e.type)}<li><time>{clock(e.at)}</time><span>{said(e.type)}</span></li>{/each}</ol>
    <h3>Code</h3>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre tabindex="0">{t.code}</pre>
    {#if t.end}
      <div class="lh"><h3>Log</h3><button class="lnk" onclick={copy}>Copy log</button></div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre tabindex="0">{t.log}</pre>
    {/if}
  </div>
</div>
