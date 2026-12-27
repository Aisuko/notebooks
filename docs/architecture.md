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

Sign-in is with GitHub, and by invitation only. With no invitations, nobody can sign in.
