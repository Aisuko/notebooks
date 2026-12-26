<script lang="ts">
  import { ICON, LOGO } from "#lib/icons"
  import { samples } from "#lib/shot"
  import Table from "#lib/Table.svelte"

  // A still picture, rendered when the site is built, with "today" at midday.
  const now = new Date().setHours(12, 0, 0, 0)
  const shot = [{ name: "", count: 0, canClear: false, tasks: samples(now) }]
</script>

<svelte:head>
  <title>Notebooks: every task, every platform, one board</title>
  <meta name="description" content="One place that knows what ran and how it went, whichever agent sent it and wherever it ran." />
  <script src="/home.js" type="module"></script>
</svelte:head>

{#snippet sign(big: string)}
  <!-- eslint-disable svelte/no-at-html-tags -- fixed drawings -->
  <a class="btn {big}" href="/auth/login" rel="external">{@html ICON.gh}{big ? "Sign in with GitHub" : "Sign in"}</a>
  <!-- eslint-enable svelte/no-at-html-tags -->
{/snippet}
{#snippet note()}<small class="sign-note">Notebooks reads your public name, username and picture. It asks for no access to your repositories.</small>{/snippet}

<!-- eslint-disable svelte/no-at-html-tags -- a fixed drawing -->
<div id="home"><section class="hero"><header class="nav"><a class="logo" href="/">{@html LOGO}Notebooks</a><a class="txt" href="#problem">The problem</a><a class="txt" href="#how">How it works</a><a class="txt" href="#why">Why Notebooks</a>{@render sign("")}</header>
<h1 class="sr">Every task, every platform, one board</h1><div class="stage"><div class="board" aria-hidden="true"><div class="head"></div><div class="rows"></div></div></div>
<div class="under"><p>One place that knows what ran and how it went, whichever agent sent it and wherever it ran.</p><div>{@render sign("big")}{@render note()}</div></div></section>
<section class="band" id="problem"><div class="in2"><h2>You have many agents. You shouldn't need many tabs.</h2><p>One agent trains a model, another cleans the data, and a third runs the tests somewhere else. Each keeps its own history, so the full picture lives only in your head.</p>
<ul class="q"><li><h3>Did it finish?</h3><div><small>Today</small>Open each platform and look</div><div><small>With Notebooks</small>Read one column</div></li><li><h3>Which agent started it?</h3><div><small>Today</small>Scroll back through the chats</div><div><small>With Notebooks</small>It's written in the row</div></li><li><h3>Where did the result go?</h3><div><small>Today</small>Search downloads and old sessions</div><div><small>With Notebooks</small>It's kept with the task</div></li></ul></div></section>
<section class="band hub" id="how"><div class="in2"><div><h2>One layer between your agents and your platforms</h2><dl><div><dt>Any agent on top</dt><dd>Use the ones you like and change them when you want. They ship tasks through MCP.</dd></div><div><dt>Notebooks in the middle</dt><dd>It collects each task's status, times and result, and keeps them together.</dd></div><div><dt>Any platform underneath</dt><dd>Work runs where it suits you, and its status comes back through MCP.</dd></div></dl></div>
<div class="iso" role="img" aria-label="Three stacked layers: agents such as Claude Code, Cursor and Codex on top, Notebooks in the middle, platforms such as Kaggle and Hugging Face underneath"><div aria-hidden="true"><div class="pl p"><b>Kaggle</b><b>Hugging Face</b><b>Your server</b></div><div class="pl m">Notebooks</div><div class="pl a"><b>Claude Code</b><b>Cursor</b><b>Codex</b></div></div></div></div></section>
<section class="band why" id="why"><div class="in2"><h2>Agents come and go. Your record of the work stays.</h2><ul><li><h3>Tasks come first</h3><p>You see the work itself, not a list of chats to dig through.</p></li><li><h3>One status for everything</h3><p>Waiting, running, finished and failed mean the same thing on every platform.</p></li><li><h3>Results you can find again</h3><p>Files, logs and times stay with the task that made them.</p></li><li><h3>You hear when it ends</h3><p>One notification says which task finished, and at what time.</p></li></ul><div class="shot" inert><Table groups={shot} platforms={3} now={now} still /></div></div></section>
<section class="band last"><div class="in2"><h2>Put every task on one board</h2><div>{@render sign("big")}{@render note()}</div></div></section>
<footer class="foot"><span>Notebooks</span></footer></div>
