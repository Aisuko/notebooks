<script lang="ts">
  import { savedTheme, setTheme } from "#lib/theme"
  let theme = $state(savedTheme())
</script>

<h2>Appearance</h2>
<p>Auto follows your device, and is the default.</p>
<fieldset>
  <legend>Theme</legend>
  <div class="opts">
    {#each [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]] as const as [key, label] (key)}
      <label><input type="radio" name="theme" id="theme-{key}" value={key} bind:group={theme} onchange={() => setTheme(key)} /><span>{label}</span></label>
    {/each}
  </div>
</fieldset>
