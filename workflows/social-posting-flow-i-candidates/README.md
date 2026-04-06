# Social Posting Flow I - Candidates

## Visual Flow

```mermaid
graph TD
  xAI_Grok_Chat_Model["xAI Grok Chat Model"]
  Structured_Output_Parser["Structured Output Parser"]
  Search_Getty_Images["Search Getty Images"]
  LLM_Post_Text_Generation["LLM Post Text Generation"]
  HTML["HTML"]
  Code["Code"]
  Loop_Over_Items["Loop Over Items"]
  Execute_Workflow["Execute Workflow"]
  Get_Getty_Image1["Get Getty Image1"]
  Download_Getty_Watermarked_Image1["Download Getty Watermarked Image1"]
  Send_a_message["Send a message"]
  Delete_files["Delete files"]
  Aggregate["Aggregate"]
  Execute_Command["Execute Command"]
  Read_Write_Files_from_Disk["Read/Write Files from Disk"]
  Last_Five_Minutes_CMS_Webhook["Last Five Minutes CMS Webhook"]
  Get_Getty_Token["Get Getty Token"]
  Call_Slack_s_files_getUploadURLExternal["Call Slack's files.getUploadURLExternal"]
  Merge["Merge"]
  Upload_Binary_To_Slack_Link["Upload Binary To Slack Link"]
  Call_Slack_s_files_completeUploadExternal_Endpoint["Call Slack's files.completeUploadExternal Endpoint"]
  Wait["Wait"]
  Search_Getty_Images --> Code
  LLM_Post_Text_Generation --> Get_Getty_Token
  HTML --> LLM_Post_Text_Generation
  Code --> Get_Getty_Image1
  Loop_Over_Items --> Aggregate
  Loop_Over_Items --> Search_Getty_Images
  Execute_Workflow --> Loop_Over_Items
  Get_Getty_Image1 --> Download_Getty_Watermarked_Image1
  Download_Getty_Watermarked_Image1 --> Execute_Workflow
  Send_a_message --> Delete_files
  Aggregate --> Execute_Command
  Execute_Command --> Read_Write_Files_from_Disk
  Read_Write_Files_from_Disk --> Call_Slack_s_files_getUploadURLExternal
  Read_Write_Files_from_Disk --> Merge
  Last_Five_Minutes_CMS_Webhook --> HTML
  Get_Getty_Token --> Loop_Over_Items
  Call_Slack_s_files_getUploadURLExternal --> Merge
  Merge --> Upload_Binary_To_Slack_Link
  Upload_Binary_To_Slack_Link --> Call_Slack_s_files_completeUploadExternal_Endpoint
  Call_Slack_s_files_completeUploadExternal_Endpoint --> Wait
  Wait --> Send_a_message
```

# Social Posting Flow I - Candidates

## Summary

This workflow monitors a CMS webhook for new articles, uses xAI Grok to generate multiple social media post candidates with relevant Getty Images, composites a visual collage of the options, and posts them to a Slack channel for editorial review and selection.

---

## Nodes Used

| Node | Purpose |
|---|---|
| **Last Five Minutes CMS Webhook** | Receives incoming article data from the CMS via HTTP POST |
| **HTML** | Extracts clean article body text from raw HTML |
| **xAI Grok Chat Model** | Provides the LLM backbone for content generation |
| **Structured Output Parser** | Enforces structured JSON output from the LLM |
| **LLM Post Text Generation** | Generates 3 topic angles with captions, Getty search terms, and post body copy |
| **Get Getty Token** | Authenticates with the Getty Images OAuth2 API |
| **Loop Over Items** | Iterates over each generated post candidate |
| **Search Getty Images** | Queries Getty Images editorial search using LLM-generated keywords |
| **Code** | Pairs generated post descriptions with Getty image URIs |
| **Get Getty Image1** | Fetches image metadata from the Getty referral URI |
| **Download Getty Watermarked Image1** | Downloads the watermarked WebP preview image |
| **Execute Workflow** | Calls the sub-workflow `Social Posting Flow II - Image Compositing` for each candidate |
| **Aggregate** | Aggregates all candidate images into a single item including binaries |
| **Execute Command** | Uses ImageMagick to composite a 2×2 labelled collage (A/B/C/D) |
| **Read/Write Files from Disk** | Reads the generated collage file into n8n as binary data |
| **Call Slack's files.getUploadURLExternal** | Requests an external upload URL from the Slack API |
| **Merge** | Combines the upload URL and collage binary data |
| **Upload Binary To Slack Link** | Uploads the collage image binary to the Slack-provided URL |
| **Call Slack's files.completeUploadExternal Endpoint** | Finalises the Slack file upload |
| **Wait** | Pauses 60 seconds to allow Slack to process the uploaded file |
| **Send a message** | Posts the collage and interactive A/B/C/D selection buttons to a Slack channel |
| **Delete files** | Cleans up temporary files and directories from disk |

---

## Execution Flow

### 1. Trigger — CMS Webhook
The workflow starts when the **Last Five Minutes CMS Webhook** receives a `POST` request containing a new article (headline, body content).

### 2. Content Extraction
The **HTML** node extracts the readable article body from the raw HTML payload, stripping scripts, images, and embeds.

### 3. AI Post Generation
The cleaned article text is passed to the **LLM Post Text Generation** chain, which uses **xAI Grok** to produce three distinct topic angles. For each angle, the LLM returns:
- A short **caption** (≤85 characters)
- A **Getty image search** keyword string
- A two-paragraph **post body**

The **Structured Output Parser** enforces the expected JSON array schema.

### 4. Getty Images Authentication
Upon successful LLM output, **Get Getty Token** performs an OAuth2 client credentials request to obtain a Bearer token for the Getty Images API.

### 5. Image Search & Download Loop
The workflow enters a **Loop Over Items** cycle, iterating over each post candidate:
1. **Search Getty Images** queries the editorial image library using the LLM-generated search terms.
2. **Code** pairs each post description with candidate image URIs.
3. **Get Getty Image1** resolves the referral URI to retrieve image metadata and delivery URLs.
4. **Download Getty Watermarked Image1** downloads the watermarked WebP preview as binary data.
5. **Execute Workflow** calls the sub-workflow `Social Posting Flow II - Image Compositing` for each description/image pair, passing the description, image URI, and contributor credit.

### 6. Collage Compositing
Once all candidates are processed:
1. **Aggregate** collects all binary image outputs into a single item.
2. **Execute Command** runs an ImageMagick `magick` command to produce a 2×2 labelled collage (`A`, `B`, `C`, `D`) saved as a JPEG to a temporary directory.
3. **Read/Write Files from Disk** reads the collage file back into n8n as binary data.

### 7. Slack Upload
1. **Call Slack's files.getUploadURLExternal** requests a Slack external upload URL.
2. **Merge** combines the upload URL metadata with the collage binary.
3. **Upload Binary To Slack Link** uploads the collage to Slack's storage.
4. **Call Slack's files.completeUploadExternal Endpoint** finalises the upload and associates it with the target channel.
5. **Wait** pauses for 60 seconds to ensure Slack has processed the file before posting.

### 8. Editorial Review Message
**Send a message** posts a Slack Block Kit message to the designated channel containing:
- The article headline as a header
- The composited collage image
- Interactive buttons (A, B, C, D) allowing an editor to select their preferred post candidate

### 9. Cleanup
After the message is sent, **Delete files** removes the temporary collage file and any other temporary directories created during execution.

---

## Dependencies & Prerequisites

- **xAI Grok API** credentials configured in n8n
- **Getty Images API** client ID and secret
- **Slack Bot Token** with `files:write` and `chat:write` scopes, posted to channel `C0A0TKFDVF0`
- **ImageMagick** installed on the n8n host machine
- Sub-workflow **Social Posting Flow II - Image Compositing** (`q6O3GHCRBNIEkXxH`) must exist and be active