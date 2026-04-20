-- D1 schema for appweb
-- Run locally:  npm run db:init:local
-- Run remote:   npm run db:init:remote

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS apps (
  id            TEXT PRIMARY KEY,
  slug          TEXT UNIQUE NOT NULL,
  name          TEXT NOT NULL,
  name_en       TEXT,
  tagline       TEXT,
  tagline_en    TEXT,
  description   TEXT,
  description_en TEXT,
  package_name  TEXT,
  icon_key      TEXT,
  accent_color  TEXT,
  source_url    TEXT,
  website_url   TEXT,
  published     INTEGER NOT NULL DEFAULT 1,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_apps_published ON apps(published, updated_at DESC);

CREATE TABLE IF NOT EXISTS versions (
  id            TEXT PRIMARY KEY,
  app_id        TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
  version_name  TEXT NOT NULL,
  version_code  INTEGER,
  min_sdk       INTEGER,
  target_sdk    INTEGER,
  size_bytes    INTEGER NOT NULL,
  sha256        TEXT NOT NULL,
  apk_key       TEXT NOT NULL,
  changelog     TEXT,
  changelog_en  TEXT,
  is_latest     INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_versions_app ON versions(app_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_versions_latest ON versions(app_id, is_latest);

CREATE TABLE IF NOT EXISTS downloads (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  version_id  TEXT NOT NULL,
  app_id      TEXT NOT NULL,
  ip_hash     TEXT,
  ua          TEXT,
  country     TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_downloads_version ON downloads(version_id);
CREATE INDEX IF NOT EXISTS idx_downloads_app_time ON downloads(app_id, created_at DESC);

CREATE TABLE IF NOT EXISTS screenshots (
  id          TEXT PRIMARY KEY,
  app_id      TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
  r2_key      TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_screenshots_app ON screenshots(app_id, sort_order);
