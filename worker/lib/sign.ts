import { base64UrlDecode, base64UrlEncode, timingSafeEqual } from "./util";

let keyCache: CryptoKey | null = null;
let keyCacheSource: string | null = null;

async function getKey(secret: string): Promise<CryptoKey> {
  if (keyCache && keyCacheSource === secret) return keyCache;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  keyCache = key;
  keyCacheSource = secret;
  return key;
}

/**
 * Create a short-lived signed download ticket.
 * Token format: base64url(payload).base64url(signature)
 * Payload is JSON {v: version_id, e: expiry_ms}.
 */
export async function signDownloadTicket(
  secret: string,
  versionId: string,
  ttlSec: number,
): Promise<string> {
  const payload = JSON.stringify({ v: versionId, e: Date.now() + ttlSec * 1000 });
  const payloadBytes = new TextEncoder().encode(payload);
  const key = await getKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, payloadBytes);
  return `${base64UrlEncode(payloadBytes)}.${base64UrlEncode(new Uint8Array(sig))}`;
}

export async function verifyDownloadTicket(
  secret: string,
  token: string,
): Promise<{ versionId: string } | null> {
  const [p, s] = token.split(".");
  if (!p || !s) return null;
  const payloadBytes = base64UrlDecode(p);
  const sigBytes = base64UrlDecode(s);
  const key = await getKey(secret);
  const expected = await crypto.subtle.sign("HMAC", key, payloadBytes);
  if (!timingSafeEqual(expected, sigBytes.buffer as ArrayBuffer)) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      v?: string;
      e?: number;
    };
    if (!parsed?.v || !parsed.e || parsed.e < Date.now()) return null;
    return { versionId: parsed.v };
  } catch {
    return null;
  }
}
