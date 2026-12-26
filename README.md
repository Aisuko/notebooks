<h1 align="center"><b>Notebooks</b></h1>

> **Every task, every platform, one board.** Notebooks takes tasks from a person or an AI tool, sends them to a platform, follows them, and keeps every status, time and result in one table.

```
Claude Code, Cursor, … ──MCP──▶ Notebooks ──MCP──▶ Kaggle
              browser ──HTTPS──▶    └─ tasks, events, results
```

The notebooks that used to live here are in [generative-ai](https://github.com/Aisuko/generative-ai).

## Version 0.1

- Kaggle is the only platform. Code runs as a private Kaggle script with internet access.
- The log appears when a run ends; Kaggle gives nothing before that.
- A run can read no datasets or Kaggle Secrets yet.
- Stopping relies on a session number that Kaggle exposes only inside a download address ([worker/kaggle.ts](worker/kaggle.ts)). If Kaggle changes that, Stop says it can't stop the run.

To report a result line and figures, have the code write `notebooks-result.json` in its working folder:

```json
{ "summary": "Found 48 topics, 9% of abstracts fit none", "figures": [["Topics", "48"], ["Coherence", "0.54"]] }
```

## Use it from an AI tool

```bash
claude mcp add --transport http notebooks https://notebooks.urakiny.workers.dev/mcp
```

Then run `/mcp` in Claude Code and sign in. Tools: `submit_task`, `list_tasks`, `get_task`, `get_logs`, `get_outputs`.

## Who can sign in

Only the GitHub accounts in `ALLOWED_GITHUB_IDS`, a secret on the Worker: numeric IDs, comma-separated. An empty or unset list lets nobody in.

## Develop

```bash
pnpm install      # also turns on the pre-commit hook (check, lint, unit tests)
make dev          # http://localhost:3000, local database, guest sign-in with sample tasks
make check-all    # everything, including Playwright and the size budget
```

The pages are SvelteKit ([src/](src/)), built to static files; the homepage is plain HTML with one script for the board. One Worker ([worker/](worker/)) handles sign-in, GraphQL, downloads, the MCP server and, every minute, the unfinished tasks. Data is in D1, OAuth grants in KV.

## Deploy

- **Pull requests:** Cloudflare Workers Builds posts a preview URL. Previews use the `notebooks-preview` database and show sample tasks; they can't connect a platform. Only allowed accounts can sign in, through a second OAuth App whose callback is `https://urakiny.workers.dev/auth/callback` with wildcard matching on; its client secret and `ALLOWED_GITHUB_IDS` go in with `wrangler preview base-config secret put`. A preview goes away when its branch is deleted, which happens on merge. Cron triggers don't run there; open pages do the checking.
- **Production:** publish a GitHub release. [release.yml](.github/workflows/release.yml) deploys it.

Set up on Cloudflare:

1. `wrangler d1 create notebooks` and `notebooks-preview`, and `wrangler kv namespace create` twice; put the four IDs in `wrangler.jsonc`, and apply `migrations/` to both databases.
2. Create a GitHub OAuth App with callback `https://notebooks.urakiny.workers.dev/auth/callback`; put its client ID in `GITHUB_CLIENT_ID`.
3. `wrangler secret put` for `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY` (both long random strings) and `ALLOWED_GITHUB_IDS`. Changing `ENCRYPTION_KEY` means entering platform tokens again.
4. Connect the repository in Workers Builds, with production builds excluded so that only a release deploys.
5. Repository secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts Edit, D1 Edit) and `CLOUDFLARE_ACCOUNT_ID`.

New migrations reach production through the release workflow. Apply them to `notebooks-preview` by hand.

## Fonts

B612 and B612 Mono, under the SIL Open Font License.

## License

[Apache 2.0](LICENSE).
