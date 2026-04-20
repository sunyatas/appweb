import type { Context, Next } from "hono";
import type { Bindings } from "../types";
import { base64UrlDecode, timingSafeEqual } from "./util";

/**
 * Cloudflare Access JWT verification.
 *
 * When the Worker is protected by an Access Application, every authorized
 * request carries `Cf-Access-Jwt-Assertion` (and a `CF_Authorization` cookie).
 * We verify the JWT signature against the team's JWKS so a direct API
 * bypass (e.g. via Workers routing before Access) is rejected.
 *
 * Docs: https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/
 */

interface Jwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
}
interface Jwks {
  keys: Jwk[];
}

interface JwtPayload {
  aud?: string | string[];
  exp?: number;
  iat?: number;
  iss?: string;
  email?: string;
  sub?: string;
  identity_nonce?: string;
}

const jwksCache = new Map<string, { fetchedAt: number; keys: Map<string, CryptoKey> }>();
const JWKS_TTL_MS = 10 * 60 * 1000;

async function loadJwks(teamDomain: string): Promise<Map<string, CryptoKey>> {
  const cached = jwksCache.get(teamDomain);
  if (cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS) {
    return cached.keys;
  }
  const url = `https://${teamDomain}/cdn-cgi/access/certs`;
  const res = await fetch(url, { cf: { cacheTtl: 300 } });
  if (!res.ok) throw new Error(`Failed to fetch Access JWKS: ${res.status}`);
  const body = (await res.json()) as Jwks;
  const keys = new Map<string, CryptoKey>();
  for (const jwk of body.keys) {
    if (jwk.kty !== "RSA") continue;
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk as JsonWebKey,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    keys.set(jwk.kid, key);
  }
  jwksCache.set(teamDomain, { fetchedAt: Date.now(), keys });
  return keys;
}

function parseJwt(token: string): { header: { kid?: string; alg?: string }; payload: JwtPayload; signedData: Uint8Array; signature: Uint8Array } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
    const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlDecode(parts[2]);
    return { header, payload, signedData, signature };
  } catch {
    return null;
  }
}

export interface AccessIdentity {
  email: string;
  sub: string;
}

export async function verifyAccessJwt(
  token: string,
  teamDomain: string,
  aud: string,
): Promise<AccessIdentity | null> {
  const parsed = parseJwt(token);
  if (!parsed) return null;
  const { header, payload, signedData, signature } = parsed;
  if (header.alg !== "RS256" || !header.kid) return null;

  const keys = await loadJwks(teamDomain);
  const key = keys.get(header.kid);
  if (!key) return null;

  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    signature.buffer as ArrayBuffer,
    signedData.buffer as ArrayBuffer,
  );
  if (!ok) return null;

  const now = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp < now) return null;
  const iss = payload.iss;
  const expectedIss = `https://${teamDomain}`;
  if (iss !== expectedIss) return null;

  const auds = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
  let audOk = false;
  const expected = new TextEncoder().encode(aud);
  for (const a of auds) {
    const candidate = new TextEncoder().encode(a);
    if (timingSafeEqual(expected.buffer as ArrayBuffer, candidate.buffer as ArrayBuffer)) {
      audOk = true;
      break;
    }
  }
  if (!audOk) return null;
  if (!payload.email || !payload.sub) return null;
  return { email: payload.email, sub: payload.sub };
}

/**
 * Hono middleware to require Access authentication.
 * Sets `c.var.user` on success.
 */
export async function requireAccess(c: Context<{ Bindings: Bindings; Variables: { user: AccessIdentity } }>, next: Next) {
  const env = c.env;

  if (env.DEV_BYPASS_AUTH === "true") {
    c.set("user", { email: "dev@localhost", sub: "dev" });
    await next();
    return;
  }

  const teamDomain = env.ACCESS_TEAM_DOMAIN;
  const aud = env.ACCESS_AUD;
  if (!teamDomain || !aud) {
    return c.json(
      {
        error: "access_not_configured",
        message:
          "Set ACCESS_TEAM_DOMAIN and ACCESS_AUD in wrangler.jsonc, and put an Access application in front of /admin and /api/admin.",
      },
      500,
    );
  }

  const token =
    c.req.header("cf-access-jwt-assertion") ||
    getCookie(c.req.header("cookie") || "", "CF_Authorization");
  if (!token) {
    return c.json({ error: "unauthorized", message: "Missing Access JWT." }, 401);
  }

  const identity = await verifyAccessJwt(token, teamDomain, aud);
  if (!identity) {
    return c.json({ error: "unauthorized", message: "Invalid Access JWT." }, 401);
  }
  c.set("user", identity);
  await next();
}

function getCookie(header: string, name: string): string | null {
  const pairs = header.split(/;\s*/);
  for (const p of pairs) {
    const eq = p.indexOf("=");
    if (eq === -1) continue;
    if (p.slice(0, eq) === name) return decodeURIComponent(p.slice(eq + 1));
  }
  return null;
}
