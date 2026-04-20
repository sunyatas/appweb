export function now(): number {
  return Date.now();
}

export function uid(): string {
  return crypto.randomUUID();
}

const b64urlChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function base64UrlEncode(bytes: Uint8Array): string {
  let str = "";
  let i = 0;
  for (; i + 3 <= bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    str +=
      b64urlChars[(n >> 18) & 63] +
      b64urlChars[(n >> 12) & 63] +
      b64urlChars[(n >> 6) & 63] +
      b64urlChars[n & 63];
  }
  if (i < bytes.length) {
    const rem = bytes.length - i;
    const b0 = bytes[i];
    const b1 = rem > 1 ? bytes[i + 1] : 0;
    const n = (b0 << 16) | (b1 << 8);
    str += b64urlChars[(n >> 18) & 63] + b64urlChars[(n >> 12) & 63];
    if (rem === 2) str += b64urlChars[(n >> 6) & 63];
  }
  return str;
}

export function base64UrlDecode(str: string): Uint8Array {
  const map = new Map<string, number>();
  for (let i = 0; i < b64urlChars.length; i++) map.set(b64urlChars[i], i);
  const out: number[] = [];
  let buf = 0;
  let bits = 0;
  for (const ch of str) {
    const v = map.get(ch);
    if (v === undefined) continue;
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

export function toHex(bytes: Uint8Array): string {
  const hex = "0123456789abcdef";
  let s = "";
  for (const b of bytes) s += hex[b >> 4] + hex[b & 0xf];
  return s;
}

/**
 * Normalize slug: lowercase, strip to [a-z0-9-], collapse dashes.
 */
export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

/**
 * Constant-time compare two equal-length buffers.
 */
export function timingSafeEqual(a: ArrayBuffer, b: ArrayBuffer): boolean {
  if (a.byteLength !== b.byteLength) return false;
  const av = new Uint8Array(a);
  const bv = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < av.length; i++) diff |= av[i] ^ bv[i];
  return diff === 0;
}

export function isSafeUrl(u: unknown): u is string {
  if (typeof u !== "string" || !u) return false;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isHexColor(u: unknown): u is string {
  return typeof u === "string" && /^#[0-9a-fA-F]{3,8}$/.test(u);
}
