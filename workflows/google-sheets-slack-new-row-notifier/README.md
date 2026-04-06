# Google Sheets → Slack New Row Notifier

## Visual Flow

```mermaid
graph TD
  Poll_Every_Minute["Poll Every Minute"]
  Read_All_Rows_from_Google_Sheet["Read All Rows from Google Sheet"]
  Detect_New_Rows["Detect New Rows"]
  Send_Slack_Notification["Send Slack Notification"]
  Poll_Every_Minute --> Read_All_Rows_from_Google_Sheet
  Read_All_Rows_from_Google_Sheet --> Detect_New_Rows
  Detect_New_Rows --> Send_Slack_Notification
```

# Google Sheets → Slack New Row Notifier

## Summary
This workflow polls a Google Sheet every minute and automatically sends a formatted Slack notification whenever new rows are detected. It uses persistent static data to track row counts between executions, ensuring only genuinely new entries trigger alerts.

---

## Nodes Used

| Node | Type | Purpose |
|------|------|---------|
| **Poll Every Minute** | Schedule Trigger | Fires the workflow on a 1-minute interval |
| **Read All Rows from Google Sheet** | Google Sheets | Reads all rows from a specified sheet range |
| **Detect New Rows** | Code (JavaScript) | Compares current row count against the last known count to identify new entries |
| **Send Slack Notification** | Slack | Posts a formatted Block Kit message to a designated Slack channel |

---

## Execution Flow

1. **Trigger** — The Schedule Trigger node fires every 60 seconds to initiate the workflow.

2. **Read Sheet Data** — The Google Sheets node reads all rows from the configured spreadsheet (`Sheet1!A:Z`), treating the first row as a header.

3. **Detect New Rows** — The Code node retrieves the previously stored row count from workflow static data (`$getWorkflowStaticData`).
   - **First run:** Stores the current row count as the baseline and exits without processing.
   - **Subsequent runs:** Slices any rows beyond the last known count, updates the stored count, and passes only the new rows downstream.
   - If no new rows are found, execution stops here.

4. **Send Slack Notification** — For each new row detected, a Slack message is posted to the configured channel using Block Kit formatting. The message includes:
   - A header announcing a new row addition
   - A dynamically rendered list of all column key-value pairs from the new row
   - A timestamp indicating when the row was detected

---

## Configuration

Before activating the workflow, update the following placeholders:

- **`YOUR_SPREADSHEET_ID_HERE`** — Replace with your Google Spreadsheet ID (found in the sheet's URL).
- **`#YOUR_CHANNEL_NAME`** — Replace with the target Slack channel (e.g., `#data-alerts`).
- Ensure valid credentials are configured for both the **Google Sheets** and **Slack** nodes.

> **Note:** On the very first execution, no Slack notification is sent. The workflow simply records the initial row count as its baseline for all future comparisons.