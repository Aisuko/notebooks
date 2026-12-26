#!/bin/sh
# The built site behind the real Worker, with a fresh local D1. No Cloudflare credentials needed.
set -e
state=$(mktemp -d)
pnpm exec wrangler d1 migrations apply notebooks-preview --local -c wrangler.local.jsonc --env-file /dev/null --persist-to "$state" >/dev/null
exec pnpm exec wrangler dev -c wrangler.local.jsonc --env-file /dev/null --persist-to "$state" --port "$1"
