<script lang="ts">
  import { onMount, tick } from "svelte"
  import { goto } from "$app/navigation"
  import { page } from "$app/state"
  import { api } from "#lib/api"
  import { MACHINES, type Machine } from "#lib/shared"

  // "Edit and run again" fills the form once. Nothing is sent until "Ship task" is pressed.
  const from = page.url.searchParams.get("from")
  let name = $state("")
  let what = $state("")
  let code = $state('print("hello from Notebooks")')
  let machine = $state<Machine>("GPU")
  let fix = $state("")
  let error = $state("")
  let connected = $state<boolean | null>(null)
  let sending = $state(false)

  onMount(async () => {
    api.connections().then((c) => (connected = c.length > 0))
    if (!from) return document.getElementById("name")?.focus({ preventScroll: true })
    const t = await api.task(from)
    if (!t) return
    ;({ name, what, code, machine, fix } = t)
    await tick()
    document.getElementById("code")?.focus({ preventScroll: true })
  })
  async function ship(e: SubmitEvent) {
    e.preventDefault()
    if (sending) return
    if (!name.trim()) {
      error = "Give the task a name so you can find it later."
      return document.getElementById("name")?.focus()
    }
    sending = true
    try {
      await api.send({ name, what, code, machine, from })
      await goto("/tasks")
    } catch (x) {
      error = x instanceof Error ? x.message : "That didn't work. Try again."
    }
    sending = false
  }
</script>

<form class="form sheetpad" onsubmit={ship} novalidate>
  <div class="f"><label for="name">Name</label><input class="in" id="name" maxlength="60" placeholder="Fine-tune the summariser" bind:value={name} /></div>
  <div class="f"><label for="what">What should it do?</label><textarea class="in" id="what" rows="2" placeholder="One or two sentences you will recognise tomorrow" bind:value={what}></textarea></div>
  {#if fix}<p class="fix" style="margin:0 0 1.1rem">{fix}</p>{/if}
  <div class="f"><label for="code">Code</label><textarea class="in code" id="code" rows="7" spellcheck="false" bind:value={code}></textarea></div>
  <fieldset>
    <legend>Ship to</legend>
    <div class="opts"><label><input type="radio" name="to" checked /><span>Kaggle</span></label></div>
  </fieldset>
  <fieldset>
    <legend>Machine</legend>
    <div class="opts">{#each MACHINES as m (m)}<label><input type="radio" name="on" id="on-{m}" value={m} bind:group={machine} /><span>{m}</span></label>{/each}</div>
  </fieldset>
  {#if error}<p class="err" role="alert">{error}</p>{/if}
  {#if connected === false}
    <p class="demo">Connect a platform first, so there is somewhere to ship this.</p>
    <a class="btn" href="/settings/platforms">Connect Kaggle</a>
  {:else}
    <button class="btn" disabled={sending || connected === null}>{sending ? "Shipping…" : "Ship task"}</button>
  {/if}
</form>
