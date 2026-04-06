#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../../../.env"

WORKFLOW_FILE="$(dirname "$0")/workflow.json"
BASE="${N8N_API_URL}"
AUTH="X-N8N-API-KEY: ${N8N_API_KEY}"
WORKFLOW_ID="yXnWDOd31NQpk9n1"

echo "Deploying Iterable Catalog workflow..."

curl -s -X PUT "${BASE}/workflows/${WORKFLOW_ID}" \
  -H "${AUTH}" \
  -H "Content-Type: application/json" \
  -d @"${WORKFLOW_FILE}" | jq '{id, name, updatedAt}'

curl -s -X POST "${BASE}/workflows/${WORKFLOW_ID}/activate" -H "${AUTH}" | jq '{id, active}'

echo "Done."
