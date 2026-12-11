#!/usr/bin/env bash
# Temporary Vercel deploy without login. Reads secrets from .env (not argv).
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ! -f .env ]]; then
  echo "Missing .env" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

: "${DATABASE_URL:?DATABASE_URL required}"
: "${SESSION_SECRET:?SESSION_SECRET required}"

npx vercel@latest deploy \
  --temporary \
  --yes \
  --name jcmt-subscription \
  --env "DATABASE_URL=${DATABASE_URL}" \
  --env "SESSION_SECRET=${SESSION_SECRET}" \
  --env "GCASH_NUMBER=${GCASH_NUMBER:-09XXXXXXXXX}" \
  --env "GCASH_NAME=${GCASH_NAME:-JCMT Subscription}" \
  --build-env "DATABASE_URL=${DATABASE_URL}" \
  --json
