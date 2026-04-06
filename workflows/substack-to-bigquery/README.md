# Substack → BigQuery Sync

Syncs Substack subscriber export CSVs from Google Drive into BigQuery. Handles both live (ongoing) syncs triggered by new file uploads and historical backfills.

---

## Workflows

| File | Workflow ID | Purpose |
|---|---|---|
| `workflow.json` | `qJ0JeFpLuoE8QOB3` | Main sync — triggered on each new CSV uploaded to Drive |
| `../substack-to-bigquery-backfill/workflow.json` | `Cdq3f7yBWdSc1nis` | Backfill — processes all existing CSVs in the Drive folder |

---

## Architecture

### Main Workflow (`workflow.json`)

```
Google Drive Trigger / Execute Workflow Trigger
    → Normalize Workflow Input  (passes backfill flag)
    → Download CSV              (Drive API)
    → Parse CSV                 (Code node — splits into 1000-row batches)
    → Build Payload             (generates staging table name, batch paths)
    → Loop Batches              (SplitInBatches)
        → Write Batch to File   (/tmp/payload_*_batch_*.json)
        → Read Payload to Binary
        → Insert All Rows       (BigQuery tabledata.insertAll, retry x5)
    → Build Pre-Merge Query     (count new vs existing records)
    → Get Pre-Merge Stats       (BigQuery query)
    → Create Staging Table
    → Build Merge Query         (conditional: skip unsubscribed clause in backfill mode)
    → Run Merge
    → Log Merge Stats
    → Drop Staging Table
    → Build Success Payload
    → Notify Success            (Slack #it-logging)
    → Cleanup                   (rm /tmp/payload_*_batch_*.json)

Error path:
    → Capture Error from Trigger
    → Build Error Payload
    → Notify Error              (Slack #it-notifications)
```

### Backfill Workflow (`../substack-to-bigquery-backfill/workflow.json`)

```
Manual Trigger / Webhook Trigger / Execute Workflow Trigger
    → Notify Backfill Start     (Slack)
    → List Drive Files          (HTTP Request → Drive API v3, pageSize=1000)
    → Split Drive Files         (Code node)
    → Filter CSV Files
    → Loop Files                (SplitInBatches)
        → Tag as Backfill       (sets backfill: true on each item)
        → Process File          (Execute Workflow → main workflow)
        → Log File Result
    → Tally Results
    → Notify Backfill Complete  (Slack)
```

---

## Key Design Decisions

**Staging table pattern** — Each import creates a temp `exports_staging_<executionId>` table, merges into `exports`, then drops it. This makes failures safe and idempotent.

**Backfill mode** — When `backfill: true` is passed, the MERGE omits the `WHEN NOT MATCHED BY SOURCE → SET Unsubscribed=true` clause. This prevents historical files (which only contain active subscribers at that point in time) from mass-marking current subscribers as unsubscribed.

**1000-row batches with insertId** — BigQuery's `tabledata.insertAll` has a 10MB payload limit. CSVs are split into 1000-row batches, each written to `/tmp` as JSON. `insertId` is set per row to prevent duplicate insertion on retry.

**Retry on 503** — `Insert All Rows` retries up to 5 times with 3s wait to handle BigQuery transient "Service unavailable" errors.

**Drive API direct HTTP** — The n8n Google Drive node (v1) has a pagination bug with Shared Drives: it doesn't pass `driveId`/`supportsAllDrives` on page 2+. The backfill uses a direct HTTP Request to the Drive Files API v3 with `pageSize=1000` instead.

---

## Credentials Required

| Credential | Used By | Purpose |
|---|---|---|
| `CeJGLvZPy1Ejfco5` (Google OAuth2) | Backfill → List Drive Files | Read files from Shared Drive |
| `QC3R45nOjQvlKQ7K` (Google Drive) | Main → Download CSV | Download CSV content |
| BigQuery service account | Main → all BQ nodes | Staging table ops + MERGE + INSERT |
| Slack webhook | Both | Success/error notifications |

---

## Target BigQuery Table

`dc-data-warehouse.substack_exports_test.exports`

Schema: `Email`, `Name`, `Stripe_plan`, `Unsubscribed`

---

## Google Drive Folder

`https://drive.google.com/drive/folders/0AN_-ElL5MmyvUk9PVA`

Shared Drive ID: `0AN_-ElL5MmyvUk9PVA`

---

## Running a Backfill

1. Open the **Substack to BigQuery Backfill** workflow in n8n
2. Click **Test workflow** (uses the Manual Trigger)
3. Watch Slack `#it-logging` for per-file progress
4. Watch `#it-notifications` for any file errors

The backfill passes `backfill: true` to the main workflow for each file, skipping the "mark unsubscribed" step.

---

## Notifications

| Event | Channel |
|---|---|
| Each file synced successfully | `#it-logging` |
| File error during backfill | `#it-notifications` |
| Workflow-level error | `#it-notifications` |
| Backfill started / complete | `#it-logging` |

Success messages include: file name, export date (parsed from filename), rows in file, new subscribers added, existing updated.
