import { Hono } from "hono";
import type { Bindings } from "../types";
import {
  getAppBySlug,
  getVersionById,
  listPublishedApps,
  listVersionsForApp,
} from "../lib/db";
import { verifyTurnstile } from "../lib/turnstile";
import { rateLimit } from "../lib/ratelimit";
import { signDownloadTicket, verifyDownloadTicket } from "../lib/sign";
import { toHex } from "../lib/util";

export const publicRoutes = new Hono<{ Bindings: Bindings }>();

function iconUrlFor(iconKey: string | null): string | null {
  if (!iconKey) return null;
  return `/api/icons/${encodeURIComponent(iconKey)}`;
}

function serializeApp<T extends { icon_key: string | null }>(row: T) {
  const { icon_key, ...rest } = row;
  return { ...rest, icon_url: iconUrlFor(icon_key) };
}

publicRoutes.get("/config", (c) => {
  return c.json({
    turnstile_site_key: c.env.TURNSTILE_SITE_KEY || "",
    max_upload_bytes: parseInt(c.env.MAX_UPLOAD_BYTES, 10) || 200 * 1024 * 1024,
  });
});

publicRoutes.get("/apps", async (c) => {
  const apps = await listPublishedApps(c.env.DB);
  return c.json({ apps: apps.map(serializeApp) });
});

publicRoutes.get("/apps/:slug", async (c) => {
  const slug = c.req.param("slug");
  const app = await getAppBySlug(c.env.DB, slug);
  if (!app || app.published === 0) return c.json({ error: "not_found" }, 404);
  const versions = await listVersionsForApp(c.env.DB, app.id);
  const download_count = versions.reduce((s, v) => s + (v.download_count || 0), 0);
  const latest = versions.find((v) => v.is_latest === 1) || versions[0];
  return c.json({
    ...serializeApp(app),
    latest_version: latest?.version_name ?? null,
    latest_version_id: latest?.id ?? null,
    download_count,
    versions: versions.map((v) => {
      const { apk_key: _apk_key, ...rest } = v;
      return rest;
    }),
  });
});

publicRoutes.get("/icons/:key", async (c) => {
  const key = c.req.param("key");
  const obj = await c.env.R2.get(key);
  if (!obj) return c.notFound();
  const headers = new Headers();
  headers.set(
    "content-type",
    obj.httpMetadata?.contentType || "application/octet-stream",
  );
  headers.set("cache-control", "public, max-age=3600, s-maxage=86400, immutable");
  if (obj.httpEtag) headers.set("etag", obj.httpEtag);
  return new Response(obj.body, { headers });
});

/**
 * Issue a short-lived signed download ticket after Turnstile verification.
 */
publicRoutes.post("/download-ticket", async (c) => {
  const body = (await c.req.json().catch(() => null)) as
    | { version_id?: string; turnstile_token?: string }
    | null;
  if (!body?.version_id || !body.turnstile_token) {
    return c.json({ error: "bad_request" }, 400);
  }

  const ip = c.req.header("cf-connecting-ip") || "0.0.0.0";
  const limit = parseInt(c.env.DOWNLOAD_RATE_LIMIT, 10) || 10;
  const windowSec = parseInt(c.env.DOWNLOAD_RATE_WINDOW, 10) || 600;
  const rl = await rateLimit(c.env.KV, `dl:${ip}`, limit, windowSec);
  if (!rl.allowed) {
    return c.json(
      { error: "rate_limited", retry_after: rl.resetIn },
      429,
      { "retry-after": String(rl.resetIn) },
    );
  }

  const ok = await verifyTurnstile(
    c.env.TURNSTILE_SECRET_KEY,
    body.turnstile_token,
    ip,
  );
  if (!ok) return c.json({ error: "captcha_failed" }, 403);

  const v = await getVersionById(c.env.DB, body.version_id);
  if (!v) return c.json({ error: "not_found" }, 404);

  const token = await signDownloadTicket(c.env.DOWNLOAD_SIGNING_KEY, v.id, 120);
  const url = `/api/download/${v.id}?t=${encodeURIComponent(token)}`;
  return c.json({ url });
});

/**
 * Stream an APK from R2 after verifying the signed ticket.
 * We record an anonymized download event (ctx.waitUntil so the response starts fast).
 */
publicRoutes.get("/download/:versionId", async (c) => {
  const versionId = c.req.param("versionId");
  const token = c.req.query("t");
  if (!token) return c.json({ error: "missing_token" }, 401);

  const verified = await verifyDownloadTicket(c.env.DOWNLOAD_SIGNING_KEY, token);
  if (!verified || verified.versionId !== versionId) {
    return c.json({ error: "invalid_token" }, 401);
  }

  const v = await getVersionById(c.env.DB, versionId);
  if (!v) return c.notFound();

  const obj = await c.env.R2.get(v.apk_key);
  if (!obj) return c.notFound();

  const ip = c.req.header("cf-connecting-ip") || "";
  const ua = c.req.header("user-agent") || "";
  const country = (c.req.raw.cf as { country?: string } | undefined)?.country ?? "";

  c.executionCtx.waitUntil(recordDownload(c.env.DB, v.id, v.app_id, ip, ua, country));

  const filename = `${v.app_id}-v${v.version_name}.apk`.replace(/[^A-Za-z0-9._-]/g, "_");
  const headers = new Headers();
  headers.set("content-type", "application/vnd.android.package-archive");
  headers.set("content-length", String(v.size_bytes));
  headers.set(
    "content-disposition",
    `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
  );
  headers.set("x-content-type-options", "nosniff");
  headers.set("cache-control", "private, no-cache");
  return new Response(obj.body, { headers });
});

async function recordDownload(
  db: D1Database,
  versionId: string,
  appId: string,
  ip: string,
  ua: string,
  country: string,
) {
  try {
    const ipHash = ip
      ? toHex(
          new Uint8Array(
            await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip)),
          ),
        ).slice(0, 16)
      : null;
    await db
      .prepare(
        `INSERT INTO downloads (version_id, app_id, ip_hash, ua, country, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(versionId, appId, ipHash, ua.slice(0, 255), country, Date.now())
      .run();
  } catch (err) {
    console.error("recordDownload failed", err);
  }
}
