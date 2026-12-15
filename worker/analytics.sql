-- جدول تتبّع الزيارات والإعلانات (Cloudflare D1)
-- نفّذ مرة واحدة: wrangler d1 execute sili_store --remote --file=./analytics.sql

CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  path TEXT,
  ad_id TEXT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_name TEXT,
  visitor_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analytics_type ON analytics_events(type, created_at);
CREATE INDEX IF NOT EXISTS idx_analytics_user ON analytics_events(user_id);
