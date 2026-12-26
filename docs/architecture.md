# Architecture

```
Claude Code, Cursor, … ──MCP──▶ Notebooks ──MCP──▶ Kaggle
              browser ──HTTPS──▶    └─ tasks, events, results
```

- Pages: SvelteKit ([src/](../src/)), built to static files; the homepage is plain HTML with one script for the board.
- One Worker ([worker/](../worker/)) handles sign-in, GraphQL, downloads, the MCP server and, every minute, the unfinished tasks.
- Data is in D1, OAuth grants in KV.
- MCP tools: `submit_task`, `list_tasks`, `get_task`, `get_logs`, `get_outputs`.

## Kaggle limits

- Code runs as a private Kaggle script with internet access.
- The log appears when a run ends.
- A run can read no datasets or Kaggle Secrets yet.
- Stop relies on a session number that Kaggle exposes only inside a download address ([worker/kaggle.ts](../worker/kaggle.ts)). If that changes, Stop says it can't stop the run.

To report a result line and figures, have the code write `notebooks-result.json` in its working folder:

```json
{ "summary": "Found 48 topics, 9% of abstracts fit none", "figures": [["Topics", "48"], ["Coherence", "0.54"]] }
```

## Sign-in

Only the GitHub accounts in `ALLOWED_GITHUB_IDS`, a Worker secret of comma-separated numeric IDs. Empty or unset lets nobody in.

## Deploy

- **Pull requests:** Cloudflare Workers Builds posts a preview URL. Previews use the `notebooks-preview` database, show sample tasks and can't connect a platform. They sign in through a second OAuth App with callback `https://urakiny.workers.dev/auth/callback` and wildcard matching on; set its client secret and `ALLOWED_GITHUB_IDS` with `wrangler preview base-config secret put`. A preview goes away when its branch is deleted. Cron triggers don't run there.
- **Production:** publish a GitHub release; [release.yml](../.github/workflows/release.yml) deploys it.

First-time setup on Cloudflare:

1. `wrangler d1 create` for `notebooks` and `notebooks-preview`, and `wrangler kv namespace create` twice; put the four IDs in `wrangler.jsonc` and apply `migrations/` to both databases.
2. Create a GitHub OAuth App with callback `https://notebooks.urakiny.workers.dev/auth/callback`; put its client ID in `GITHUB_CLIENT_ID`.
3. `wrangler secret put` for `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY` (both long random strings) and `ALLOWED_GITHUB_IDS`. Changing `ENCRYPTION_KEY` means entering platform tokens again.
4. Connect the repository in Workers Builds, excluding production builds.
5. Add repository secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts Edit, D1 Edit) and `CLOUDFLARE_ACCOUNT_ID`.

The release workflow applies new migrations to production. Apply them to `notebooks-preview` by hand.
