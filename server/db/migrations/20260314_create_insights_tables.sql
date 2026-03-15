CREATE TABLE IF NOT EXISTS campaign_metrics (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT NOT NULL,
  campaign_id BIGINT NOT NULL,
  campaign_name TEXT,
  channel_type TEXT,
  date DATE NOT NULL,
  impressions BIGINT DEFAULT 0,
  clicks BIGINT DEFAULT 0,
  cost_micros BIGINT DEFAULT 0,
  conversions NUMERIC DEFAULT 0,
  impression_share NUMERIC,
  quality_score SMALLINT,
  device TEXT DEFAULT '',
  location_id TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_campaign_metrics_key
  ON campaign_metrics (customer_id, campaign_id, date, device, location_id);
CREATE INDEX IF NOT EXISTS idx_campaign_metrics_campaign_date
  ON campaign_metrics (campaign_id, date);

CREATE TABLE IF NOT EXISTS keyword_metrics (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT NOT NULL,
  campaign_id BIGINT,
  ad_group_id BIGINT,
  keyword_id BIGINT NOT NULL,
  keyword_text TEXT,
  match_type TEXT,
  date DATE NOT NULL,
  impressions BIGINT DEFAULT 0,
  clicks BIGINT DEFAULT 0,
  cost_micros BIGINT DEFAULT 0,
  conversions NUMERIC DEFAULT 0,
  impression_share NUMERIC,
  quality_score SMALLINT,
  device TEXT DEFAULT '',
  location_id TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_keyword_metrics_key
  ON keyword_metrics (customer_id, keyword_id, date, device, location_id);
CREATE INDEX IF NOT EXISTS idx_keyword_metrics_keyword_date
  ON keyword_metrics (keyword_id, date);

CREATE TABLE IF NOT EXISTS ad_metrics (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT NOT NULL,
  campaign_id BIGINT,
  ad_group_id BIGINT,
  ad_id BIGINT NOT NULL,
  ad_name TEXT,
  ad_type TEXT,
  date DATE NOT NULL,
  impressions BIGINT DEFAULT 0,
  clicks BIGINT DEFAULT 0,
  cost_micros BIGINT DEFAULT 0,
  conversions NUMERIC DEFAULT 0,
  impression_share NUMERIC,
  quality_score SMALLINT,
  device TEXT DEFAULT '',
  location_id TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ad_metrics_key
  ON ad_metrics (customer_id, ad_id, date, device, location_id);
CREATE INDEX IF NOT EXISTS idx_ad_metrics_ad_date
  ON ad_metrics (ad_id, date);

CREATE TABLE IF NOT EXISTS insights (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT,
  campaign_id BIGINT,
  ad_id BIGINT,
  keyword_id BIGINT,
  insight_type TEXT NOT NULL,
  severity SMALLINT,
  metric_snapshot JSONB,
  reason TEXT,
  recommended_action JSONB,
  detected_at TIMESTAMP DEFAULT now(),
  applied BOOLEAN DEFAULT FALSE,
  ignored BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_insights_customer_detected_at
  ON insights (customer_id, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_insights_campaign_type
  ON insights (campaign_id, insight_type);

CREATE TABLE IF NOT EXISTS recommendations (
  id BIGSERIAL PRIMARY KEY,
  insight_id BIGINT REFERENCES insights(id),
  engine TEXT,
  text TEXT,
  actions JSONB,
  score NUMERIC,
  created_at TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recommendations_insight
  ON recommendations (insight_id);

CREATE TABLE IF NOT EXISTS etl_runs (
  id BIGSERIAL PRIMARY KEY,
  run_type TEXT NOT NULL,
  customer_id BIGINT,
  started_at TIMESTAMP DEFAULT now(),
  finished_at TIMESTAMP,
  status TEXT DEFAULT 'running',
  api_operations INTEGER DEFAULT 0,
  log JSONB DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT,
  action TEXT,
  payload JSONB,
  created_at TIMESTAMP DEFAULT now()
);
