import type { AppRow, VersionRow } from "../types";

export interface AppSummary extends AppRow {
  latest_version: string | null;
  latest_version_id: string | null;
  download_count: number;
}

export async function listPublishedApps(db: D1Database): Promise<AppSummary[]> {
  const { results } = await db
    .prepare(
      `
      SELECT a.*,
        (SELECT v.version_name FROM versions v WHERE v.app_id = a.id ORDER BY v.is_latest DESC, v.created_at DESC LIMIT 1) AS latest_version,
        (SELECT v.id           FROM versions v WHERE v.app_id = a.id ORDER BY v.is_latest DESC, v.created_at DESC LIMIT 1) AS latest_version_id,
        (SELECT COUNT(*)       FROM downloads d WHERE d.app_id = a.id) AS download_count
      FROM apps a
      WHERE a.published = 1
      ORDER BY a.updated_at DESC
      `,
    )
    .all<AppSummary>();
  return results ?? [];
}

export async function listAllApps(db: D1Database): Promise<AppSummary[]> {
  const { results } = await db
    .prepare(
      `
      SELECT a.*,
        (SELECT v.version_name FROM versions v WHERE v.app_id = a.id ORDER BY v.is_latest DESC, v.created_at DESC LIMIT 1) AS latest_version,
        (SELECT v.id           FROM versions v WHERE v.app_id = a.id ORDER BY v.is_latest DESC, v.created_at DESC LIMIT 1) AS latest_version_id,
        (SELECT COUNT(*)       FROM downloads d WHERE d.app_id = a.id) AS download_count
      FROM apps a
      ORDER BY a.updated_at DESC
      `,
    )
    .all<AppSummary>();
  return results ?? [];
}

export async function getAppBySlug(db: D1Database, slug: string): Promise<AppRow | null> {
  return await db
    .prepare("SELECT * FROM apps WHERE slug = ? LIMIT 1")
    .bind(slug)
    .first<AppRow>();
}

export async function getAppById(db: D1Database, id: string): Promise<AppRow | null> {
  return await db
    .prepare("SELECT * FROM apps WHERE id = ? LIMIT 1")
    .bind(id)
    .first<AppRow>();
}

export async function listVersionsForApp(
  db: D1Database,
  appId: string,
): Promise<(VersionRow & { download_count: number })[]> {
  const { results } = await db
    .prepare(
      `
      SELECT v.*,
        (SELECT COUNT(*) FROM downloads d WHERE d.version_id = v.id) AS download_count
      FROM versions v
      WHERE v.app_id = ?
      ORDER BY v.is_latest DESC, v.created_at DESC
      `,
    )
    .bind(appId)
    .all<VersionRow & { download_count: number }>();
  return results ?? [];
}

export async function getVersionById(
  db: D1Database,
  id: string,
): Promise<VersionRow | null> {
  return await db
    .prepare("SELECT * FROM versions WHERE id = ? LIMIT 1")
    .bind(id)
    .first<VersionRow>();
}

export async function countDownloadsForApp(
  db: D1Database,
  appId: string,
): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS c FROM downloads WHERE app_id = ?")
    .bind(appId)
    .first<{ c: number }>();
  return row?.c ?? 0;
}
