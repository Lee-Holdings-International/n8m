#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../../../.env"

WORKFLOW_ID="yXnWDOd31NQpk9n1"
BASE="${N8N_API_URL}"
AUTH="X-N8N-API-KEY: ${N8N_API_KEY}"

echo "Rolling back workflow ${WORKFLOW_ID}..."

curl -s -X POST "${BASE}/workflows/${WORKFLOW_ID}/deactivate" -H "${AUTH}"

git checkout HEAD~1 -- "$(dirname "$0")/workflow.json"

curl -s -X PUT "${BASE}/workflows/${WORKFLOW_ID}" \
  -H "${AUTH}" \
  -H "Content-Type: application/json" \
  -d @"$(dirname "$0")/workflow.json" | jq '{id, name, updatedAt}'

echo "Rolled back."
