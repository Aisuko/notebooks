<script lang="ts">
  import { page } from "$app/state"
  let { children } = $props()
  const TABS = [["appearance", "Appearance"], ["platforms", "Platforms"]]
</script>

<div class="set">
  <nav aria-label="Settings">
    {#each TABS as [key, label] (key)}
      <a href="/settings/{key}" aria-current={page.url.pathname === `/settings/${key}` ? "page" : undefined}>{label}</a>
    {/each}
  </nav>
  <div class="sec">{@render children()}</div>
</div>
