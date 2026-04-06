# Updating Iterable Catalog from Rambo Updates

## Purpose
Keeps the `dailycaller-com-posts` Iterable catalog in sync with Daily Caller CMS (Rambo) — upserts article data on publish/update, deletes on removal.

## Trigger
- Type: Webhook
- URL: `https://n8n.dailycaller.com/webhook/cms-update`
- Method: POST
- Auth: Header auth — requires a configured `headerAuth` credential on the Webhook node

## Required Credentials
- `httpQueryAuth` — "DC API Rambo Key" (`ppGagaE6kNdZ6fbN`) — already configured
- `httpHeaderAuth` — "Iterable API Key" (`TdxSCag5VFGgoQM1`) — created 2026-04-06

## Required Environment Variables
- `N8N_API_URL`
- `N8N_API_KEY`
- `ITERABLE_API_KEY` (stored in root `.env`)

## Expected Webhook Payload (from Rambo)
```json
{
  "url": "https://dailycaller.com/2026/01/01/article-slug/",
  "post_id": "8610356"
}
```
- `url` — used to fetch current article data from DC API (or confirm 404)
- `post_id` — used as the Iterable catalog `itemId` on delete

## Data Flow
```
Webhook (POST /cms-update)
  → Fetch DC API (singlepost by URL path)
  → [404] Check if deleted → Delete from dailycaller-com-posts/{post_id}
  → [200] Check if redirected → Parse DC API Response → Upsert to dailycaller-com-posts/{ID}
  → Respond OK {"status": "ok"}
```

## Catalog
`dailycaller-com-posts` (37,856+ items as of 2026-04-06)

Fields synced: `Title`, `Published`, `URL`, `Categories`, `SEODescription`, `Section`, `Image`, `Author`, `Tags`, `Excerpt`

## Security Notes
- Webhook auth is set to `headerAuth` — ensure the Webhook node has a header credential assigned before activating
- Iterable API key stored as n8n credential, not hardcoded
- DC API response is parsed safely with try/catch; malformed responses throw before reaching Iterable

## Deploy
```bash
bash deploy.sh
```

## Rollback
```bash
bash rollback.sh yXnWDOd31NQpk9n1
```
