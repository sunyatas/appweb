import { Hono } from "hono";
import type { AccessIdentity } from "../lib/access";
import { requireAccess } from "../lib/access";
import type { AppRow, Bindings, VersionRow } from "../types";
import {
  getAppById,
  getAppBySlug,
  getVersionById,
  listAllApps,
  listVersionsForApp,
} from "../lib/db";
import { isHexColor, isSafeUrl, normalizeSlug, now, toHex, uid } from "../lib/util";

type AdminCtx = { Bindings: Bindings; Variables: { user: AccessIdentity } };

export const adminRoutes = new Hono<AdminCtx>();

adminRoutes.use("*", requireAccess);

function iconUrlFor(iconKey: string | null): string | null {
  return iconKey ? `/api/icons/${encodeURIComponent(iconKey)}` : null;
}

function serializeApp<T extends { icon_key: string | null }>(row: T) {
  const { icon_key, ...rest } = row;
  return { ...rest, icon_url: iconUrlFor(icon_key) };
}

interface AppInput {
  slug?: unknown;
  name?: unknown;
  name_en?: unknown;
  tagline?: unknown;
  tagline_en?: unknown;
  description?: unknown;
  description_en?: unknown;
  package_name?: unknown;
  accent_color?: unknown;
  source_url?: unknown;
  website_url?: unknown;
  published?: unknown;
}

function clean(input: AppInput): {
  ok: true;
  data: Omit<AppRow, "id" | "icon_key" | "created_at" | "updated_at">;
} | { ok: false; error: string } {
  if (typeof input.name !== "string" || input.name.length === 0 || input.name.length > 120) {
    return { ok: false, error: "invalid name" };
  }
  const rawSlug = typeof input.slug === "string" ? input.slug : "";
  const slug = normalizeSlug(rawSlug);
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) {
    return { ok: false, error: "invalid slug" };
  }
  const str = (v: unknown, max: number): string | null => {
    if (v == null || v === "") return null;
    if (typeof v !== "string") return null;
    return v.slice(0, max);
  };
  const pkg = str(input.package_name, 200);
  if (pkg && !/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(pkg)) {
    return { ok: false, error: "invalid package_name" };
  }
  const accent =
    input.accent_color == null || input.accent_color === ""
      ? null
      : isHexColor(input.accent_color)
        ? (input.accent_color as string)
        : "__bad__";
  if (accent === "__bad__") return { ok: false, error: "invalid accent_color" };

  const src = input.source_url == null || input.source_url === "" ? null : input.source_url;
  if (src !== null && !isSafeUrl(src)) return { ok: false, error: "invalid source_url" };
  const site = input.website_url == null || input.website_url === "" ? null : input.website_url;
  if (site !== null && !isSafeUrl(site)) return { ok: false, error: "invalid website_url" };

  return {
    ok: true,
    data: {
      slug,
      name: input.name.slice(0, 120),
      name_en: str(input.name_en, 120),
      tagline: str(input.tagline, 200),
      tagline_en: str(input.tagline_en, 200),
      description: str(input.description, 20_000),
      description_en: str(input.description_en, 20_000),
      package_name: pkg,
      accent_color: accent,
      source_url: src,
      website_url: site,
      published: input.published ? 1 : 0,
    },
  };
}

adminRoutes.get("/apps", async (c) => {
  const rows = await listAllApps(c.env.DB);
  const withVersions = await Promise.all(
    rows.map(async (r) => ({
      ...serializeApp(r),
      versions: (await listVersionsForApp(c.env.DB, r.id)).map((v) => {
        const { apk_key: _k, ...rest } = v;
        return rest;
      }),
    })),
  );
  return c.json({ apps: withVersions });
});

adminRoutes.post("/apps", async (c) => {
  const body = (await c.req.json().catch(() => null)) as AppInput | null;
  if (!body) return c.json({ error: "bad_json" }, 400);
  const v = clean(body);
  if (!v.ok) return c.json({ error: v.error }, 400);

  const existing = await getAppBySlug(c.env.DB, v.data.slug);
  if (existing) return c.json({ error: "slug_taken" }, 409);

  const id = uid();
  const ts = now();
  await c.env.DB
    .prepare(
      `INSERT INTO apps (id, slug, name, name_en, tagline, tagline_en,
         description, description_en, package_name, icon_key, accent_color,
         source_url, website_url, published, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      v.data.slug,
      v.data.name,
      v.data.name_en,
      v.data.tagline,
      v.data.tagline_en,
      v.data.description,
      v.data.description_en,
      v.data.package_name,
      v.data.accent_color,
      v.data.source_url,
      v.data.website_url,
      v.data.published,
      ts,
      ts,
    )
    .run();
  const row = await getAppById(c.env.DB, id);
  return c.json({ app: { ...serializeApp(row!), versions: [] } });
});

adminRoutes.put("/apps/:id", async (c) => {
  const id = c.req.param("id");
  const current = await getAppById(c.env.DB, id);
  if (!current) return c.json({ error: "not_found" }, 404);

  const body = (await c.req.json().catch(() => null)) as AppInput | null;
  if (!body) return c.json({ error: "bad_json" }, 400);
  const v = clean(body);
  if (!v.ok) return c.json({ error: v.error }, 400);

  if (v.data.slug !== current.slug) {
    const taken = await getAppBySlug(c.env.DB, v.data.slug);
    if (taken && taken.id !== id) return c.json({ error: "slug_taken" }, 409);
  }

  await c.env.DB
    .prepare(
      `UPDATE apps SET slug=?, name=?, name_en=?, tagline=?, tagline_en=?,
        description=?, description_en=?, package_name=?, accent_color=?,
        source_url=?, website_url=?, published=?, updated_at=?
       WHERE id=?`,
    )
    .bind(
      v.data.slug,
      v.data.name,
      v.data.name_en,
      v.data.tagline,
      v.data.tagline_en,
      v.data.description,
      v.data.description_en,
      v.data.package_name,
      v.data.accent_color,
      v.data.source_url,
      v.data.website_url,
      v.data.published,
      now(),
      id,
    )
    .run();

  const row = await getAppById(c.env.DB, id);
  const versions = await listVersionsForApp(c.env.DB, id);
  return c.json({
    app: {
      ...serializeApp(row!),
      versions: versions.map((x) => {
        const { apk_key: _k, ...r } = x;
        return r;
      }),
    },
  });
});

adminRoutes.delete("/apps/:id", async (c) => {
  const id = c.req.param("id");
  const current = await getAppById(c.env.DB, id);
  if (!current) return c.json({ error: "not_found" }, 404);

  const versions = await listVersionsForApp(c.env.DB, id);
  const keysToDelete: string[] = [];
  for (const v of versions) keysToDelete.push((v as unknown as VersionRow).apk_key);
  if (current.icon_key) keysToDelete.push(current.icon_key);

  if (keysToDelete.length > 0) {
    // R2 delete supports up to 1000 keys per call.
    for (let i = 0; i < keysToDelete.length; i += 1000) {
      await c.env.R2.delete(keysToDelete.slice(i, i + 1000));
    }
  }

  await c.env.DB.prepare("DELETE FROM apps WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});

/**
 * Icon upload: raw body, content-type sets the MIME.
 * Max 1 MiB; PNG/JPEG/WebP only.
 */
adminRoutes.post("/apps/:id/icon", async (c) => {
  const id = c.req.param("id");
  const app = await getAppById(c.env.DB, id);
  if (!app) return c.json({ error: "not_found" }, 404);

  const ct = c.req.header("content-type") || "application/octet-stream";
  if (!/^image\/(png|jpeg|webp)$/.test(ct)) {
    return c.json({ error: "bad_content_type" }, 400);
  }
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength === 0 || buf.byteLength > 1024 * 1024) {
    return c.json({ error: "icon_too_large" }, 413);
  }

  const key = `icons/${app.id}-${Date.now()}`;
  await c.env.R2.put(key, buf, { httpMetadata: { contentType: ct } });

  if (app.icon_key && app.icon_key !== key) {
    await c.env.R2.delete(app.icon_key).catch(() => undefined);
  }

  await c.env.DB
    .prepare("UPDATE apps SET icon_key=?, updated_at=? WHERE id=?")
    .bind(key, now(), id)
    .run();

  return c.json({ icon_url: iconUrlFor(key) });
});

interface VersionMeta {
  version_name?: string;
  version_code?: number;
  min_sdk?: number;
  target_sdk?: number;
  changelog?: string;
  changelog_en?: string;
}

function parseMeta(header: string | null): VersionMeta | null {
  if (!header) return null;
  try {
    const json = new TextDecoder().decode(
      Uint8Array.from(atob(header), (ch) => ch.charCodeAt(0)),
    );
    const parsed = JSON.parse(decodeURIComponent(escape(json))) as VersionMeta;
    return parsed;
  } catch {
    try {
      const json = atob(header);
      return JSON.parse(json) as VersionMeta;
    } catch {
      return null;
    }
  }
}

/**
 * APK upload: raw body = APK bytes; metadata in `x-apk-meta` header (base64 JSON).
 *
 * Streams the body directly to R2 (never buffers the whole APK in memory),
 * while tee-ing a second branch into `crypto.DigestStream("SHA-256")` to
 * capture the content hash concurrently. This avoids the 128 MB Worker
 * memory ceiling and keeps the end-to-end connection short-lived.
 */
adminRoutes.post("/apps/:id/versions", async (c) => {
  const id = c.req.param("id");
  const app = await getAppById(c.env.DB, id);
  if (!app) return c.json({ error: "not_found" }, 404);

  const meta = parseMeta(c.req.header("x-apk-meta") ?? null);
  if (!meta || typeof meta.version_name !== "string" || !meta.version_name) {
    return c.json({ error: "missing_version_meta" }, 400);
  }
  const versionName = meta.version_name.slice(0, 40);
  if (!/^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(versionName)) {
    return c.json({ error: "invalid_version_name" }, 400);
  }

  const maxBytes = parseInt(c.env.MAX_UPLOAD_BYTES, 10) || 200 * 1024 * 1024;
  const contentLength = parseInt(c.req.header("content-length") || "0", 10);
  if (contentLength && contentLength > maxBytes) {
    return c.json({ error: "file_too_large", max: maxBytes }, 413);
  }

  const body = c.req.raw.body;
  if (!body) return c.json({ error: "empty_file" }, 400);

  const [toR2, toDigest] = body.tee();
  const digestStream = new crypto.DigestStream("SHA-256");
  const digestPromise = toDigest.pipeTo(digestStream);

  const versionId = uid();
  const apkKey = `apks/${app.id}/${versionId}.apk`;

  let r2obj;
  try {
    r2obj = await c.env.R2.put(apkKey, toR2, {
      httpMetadata: { contentType: "application/vnd.android.package-archive" },
    });
  } catch (err) {
    console.error("R2 put failed", err);
    return c.json({ error: "r2_put_failed", message: (err as Error).message }, 502);
  }
  await digestPromise;
  const sha256 = toHex(new Uint8Array(await digestStream.digest));
  const size = r2obj?.size ?? contentLength;

  if (size === 0) {
    await c.env.R2.delete(apkKey).catch(() => undefined);
    return c.json({ error: "empty_file" }, 400);
  }
  if (size > maxBytes) {
    await c.env.R2.delete(apkKey).catch(() => undefined);
    return c.json({ error: "file_too_large", max: maxBytes }, 413);
  }

  // Validate APK (ZIP) magic by reading the first 4 bytes back from R2.
  // This is cheap — a single ranged GET on the object we just wrote.
  const headCheck = await c.env.R2.get(apkKey, { range: { offset: 0, length: 4 } });
  if (headCheck) {
    const bytes = new Uint8Array(await headCheck.arrayBuffer());
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (!isZip) {
      await c.env.R2.delete(apkKey).catch(() => undefined);
      return c.json({ error: "not_a_zip_or_apk" }, 400);
    }
  }

  const ts = now();
  const stmts = [
    c.env.DB.prepare("UPDATE versions SET is_latest = 0 WHERE app_id = ?").bind(app.id),
    c.env.DB
      .prepare(
        `INSERT INTO versions (id, app_id, version_name, version_code, min_sdk, target_sdk,
          size_bytes, sha256, apk_key, changelog, changelog_en, is_latest, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
      .bind(
        versionId,
        app.id,
        versionName,
        typeof meta.version_code === "number" ? meta.version_code : null,
        typeof meta.min_sdk === "number" ? meta.min_sdk : null,
        typeof meta.target_sdk === "number" ? meta.target_sdk : null,
        size,
        sha256,
        apkKey,
        meta.changelog ? String(meta.changelog).slice(0, 10_000) : null,
        meta.changelog_en ? String(meta.changelog_en).slice(0, 10_000) : null,
        ts,
      ),
    c.env.DB.prepare("UPDATE apps SET updated_at=? WHERE id=?").bind(ts, app.id),
  ];
  await c.env.DB.batch(stmts);

  const v = await getVersionById(c.env.DB, versionId);
  const { apk_key: _k, ...safe } = v!;
  return c.json({ version: { ...safe, download_count: 0 } });
});

adminRoutes.post("/versions/:id/latest", async (c) => {
  const id = c.req.param("id");
  const v = await getVersionById(c.env.DB, id);
  if (!v) return c.json({ error: "not_found" }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE versions SET is_latest = 0 WHERE app_id = ?").bind(v.app_id),
    c.env.DB.prepare("UPDATE versions SET is_latest = 1 WHERE id = ?").bind(v.id),
    c.env.DB.prepare("UPDATE apps SET updated_at = ? WHERE id = ?").bind(now(), v.app_id),
  ]);
  return c.json({ ok: true });
});

adminRoutes.delete("/versions/:id", async (c) => {
  const id = c.req.param("id");
  const v = await getVersionById(c.env.DB, id);
  if (!v) return c.json({ error: "not_found" }, 404);
  await c.env.R2.delete(v.apk_key).catch(() => undefined);
  await c.env.DB.prepare("DELETE FROM versions WHERE id = ?").bind(id).run();

  const latest = await c.env.DB
    .prepare("SELECT id FROM versions WHERE app_id = ? ORDER BY created_at DESC LIMIT 1")
    .bind(v.app_id)
    .first<{ id: string }>();
  if (latest) {
    await c.env.DB
      .prepare("UPDATE versions SET is_latest = 1 WHERE id = ?")
      .bind(latest.id)
      .run();
  }
  return c.json({ ok: true });
});
