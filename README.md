# Google Ads Insights Dashboard

HTML/CSS/JS frontend with an Express backend for:

- Google Ads metric ingestion
- detector-based insights
- rules + DeepSeek recommendations
- client PDF reporting
- optional Postgres persistence with in-memory fallback

## Structure

```text
.
|-- client/
|   |-- index.html
|   `-- src/
|       |-- api/
|       |-- components/
|       |-- pages/
|       `-- styles/
|-- server/
|   |-- app.js
|   |-- config/
|   |-- controllers/
|   |-- db/
|   |-- models/
|   |-- routes/
|   |-- services/
|   |   |-- etl/
|   |   `-- insights/
|   `-- tests/
|-- postman/
|-- .env.example
`-- package.json
```

## Main Endpoints

- `GET /api/insights/overview`
- `GET /api/insights/campaign/:campaignId`
- `POST /api/insights/generate`
- `GET /api/insights/recommendations/:insightId`
- `POST /api/insights/apply`
- `GET /api/insights/report`
- `GET /api/metrics`

## Run

1. Install dependencies:

```bash
npm install
```

2. Create `.env` from `.env.example`

3. Start the app:

```bash
npm run dev
```

4. Open:

```text
http://localhost:3000
```

## Key Env Vars

- `GOOGLE_ADS_DEVELOPER_TOKEN`
- `GOOGLE_ADS_CLIENT_ID`
- `GOOGLE_ADS_CLIENT_SECRET`
- `GOOGLE_ADS_REFRESH_TOKEN`
- `GOOGLE_ADS_LOGIN_CUSTOMER_ID`
- `GOOGLE_ADS_CUSTOMER_ID`
- `DATABASE_URL`
- `DEEPSEEK_API_KEY`
- `DEEPSEEK_ENABLED`
- `INSIGHTS_ENABLED`
- `INSIGHTS_CONFIG_PATH`
- `ALLOW_INSIGHT_APPLY`

## ETL

The ingestion entrypoint is:

- [metrics.ingest.js](/Users/tanishaaggarwal/kavya01/google-ads-dashboard/server/services/etl/metrics.ingest.js)

Available flows:

- daily snapshot: previous day
- hourly incremental: short recent window
- on-demand ingest: used automatically by the insights engine

## Insights Engine

Detector modules live in:

- [server/services/insights](/Users/tanishaaggarwal/kavya01/google-ads-dashboard/server/services/insights)

Implemented detectors:

- low CTR
- high CPA
- wasted spend
- low quality score
- low impression share
- keyword cannibalization
- device/location anomalies
- ad scheduling opportunities

## DeepSeek

DeepSeek is optional. When enabled, it augments rule-based recommendations using the prompt template embedded in:

- [deepseek.service.js](/Users/tanishaaggarwal/kavya01/google-ads-dashboard/server/services/deepseek.service.js)

If DeepSeek is unavailable or slow, the app falls back to deterministic recommendations.

## Persistence

SQL migration:

- [20260314_create_insights_tables.sql](/Users/tanishaaggarwal/kavya01/google-ads-dashboard/server/db/migrations/20260314_create_insights_tables.sql)

If `DATABASE_URL` is missing or the DB connection fails, the app falls back to the in-memory store so insights can still run locally.

## Tests

Run backend tests:

```bash
npm run test:server
```

Postman collection:

- [google-ads-insights.postman_collection.json](/Users/tanishaaggarwal/kavya01/google-ads-dashboard/postman/google-ads-insights.postman_collection.json)
