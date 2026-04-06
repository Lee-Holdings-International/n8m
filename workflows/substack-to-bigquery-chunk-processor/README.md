# Substack → BigQuery Chunk Processor

Sub-workflow that processes a single CSV chunk and inserts rows into a BigQuery staging table. Called by the main `substack-to-bigquery` workflow — not triggered directly.

## Trigger
- Type: Execute Workflow Trigger (sub-workflow only)
- Direct trigger: not applicable

## Dependencies
- Called by: `substack-to-bigquery`

## Input (from parent workflow)
| Field | Type | Description |
|-------|------|-------------|
| `filePath` | string | Path to the chunk file on disk (`/tmp/...`) |
| `tmpDir` | string | Temp directory containing `header.csv` and chunk files |
| `stagingTable` | string | BigQuery staging table name for this execution |

## Output
| Field | Type | Description |
|-------|------|-------------|
| `ok` | boolean | true if insert had zero errors |
| `rowCount` | number | Rows processed |
| `errorCount` | number | BigQuery insert errors |

## Data Flow
```
Execute Workflow Trigger
  → Write Rows to Disk    (parse CSV chunk, write rows JSON to /tmp)
  → Load Rows for Insert  (read rows back immediately before insert)
  → Insert to Staging     (BigQuery tabledata.insertAll)
  → Log and Cleanup       (delete temp rows file, return summary)

Error path (any node):
  → Capture Chunk Error   (normalizes BQ/HTTP/API errors, rethrows)
```

## Required Credentials
- Google Service Account (`googleApi`) — BigQuery write access to `dc-data-warehouse`

## Required Environment Variables
- `N8N_API_URL`
- `N8N_API_KEY`

## Security Notes
- Rows are written to `/tmp` and immediately deleted after insert — never held in n8n item memory
- `insertId` per row prevents duplicate insertion on retry
- Error capture normalizes error messages before rethrowing — no raw stack traces propagated
