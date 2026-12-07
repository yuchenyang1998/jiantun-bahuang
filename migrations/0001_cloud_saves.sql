-- Cloudflare D1 schema for 《剑吞八荒》 cloud saves
-- Note: API functions also auto-run CREATE TABLE IF NOT EXISTS on cold start,
-- so binding DB in Cloudflare Pages works immediately even without manual migration.

CREATE TABLE IF NOT EXISTS player_saves (
  sync_code TEXT PRIMARY KEY,
  alias TEXT,
  alias_key TEXT UNIQUE,
  pass_hash TEXT,
  pass_salt TEXT,
  save_json TEXT NOT NULL,
  best_power INTEGER NOT NULL DEFAULT 0,
  total_wins INTEGER NOT NULL DEFAULT 0,
  total_kills INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_player_saves_alias_key ON player_saves(alias_key);
CREATE INDEX IF NOT EXISTS idx_player_saves_power ON player_saves(best_power DESC);
