/**
 * Bindings for the Worker. Keep in sync with wrangler.jsonc.
 * Run `npx wrangler types` to regenerate `worker-configuration.d.ts`.
 */
export interface Bindings {
  ASSETS: Fetcher;
  DB: D1Database;
  R2: R2Bucket;
  KV: KVNamespace;

  // Vars
  SITE_NAME: string;
  SITE_URL: string;
  TURNSTILE_SITE_KEY: string;
  MAX_UPLOAD_BYTES: string;
  DOWNLOAD_RATE_LIMIT: string;
  DOWNLOAD_RATE_WINDOW: string;

  // Optional vars (set via wrangler deploy / dashboard)
  ACCESS_TEAM_DOMAIN?: string; // e.g. "mycompany.cloudflareaccess.com"
  ACCESS_AUD?: string; // Access application AUD tag
  DEV_BYPASS_AUTH?: string; // "true" to bypass Access locally (NEVER in prod)

  // Secrets (added via `wrangler secret put`)
  TURNSTILE_SECRET_KEY: string;
  DOWNLOAD_SIGNING_KEY: string;
}

export interface AppRow {
  id: string;
  slug: string;
  name: string;
  name_en: string | null;
  tagline: string | null;
  tagline_en: string | null;
  description: string | null;
  description_en: string | null;
  package_name: string | null;
  icon_key: string | null;
  accent_color: string | null;
  source_url: string | null;
  website_url: string | null;
  published: number;
  created_at: number;
  updated_at: number;
}

export interface VersionRow {
  id: string;
  app_id: string;
  version_name: string;
  version_code: number | null;
  min_sdk: number | null;
  target_sdk: number | null;
  size_bytes: number;
  sha256: string;
  apk_key: string;
  changelog: string | null;
  changelog_en: string | null;
  is_latest: number;
  created_at: number;
}
