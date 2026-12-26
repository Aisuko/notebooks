<script lang="ts">
  import { GLYPH } from "./icons"
  import { WORD, type Status } from "./shared"
  let { status }: { status: Status } = $props()
</script>

<!-- eslint-disable-next-line svelte/no-at-html-tags -->
<span class="st {status}">{@html GLYPH[status]}{WORD[status]}</span>
