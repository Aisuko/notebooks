<script lang="ts">
  import { onMount } from "svelte"
  import "../app.css"
  import { followDevice } from "#lib/theme"

  let { children } = $props()
  onMount(followDevice)
</script>

{@render children()}
