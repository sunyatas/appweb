/**
 * Simple fixed-window rate limiter backed by Workers KV.
 * For extremely high-traffic scenarios consider the built-in `unsafe.ratelimit` API
 * or a Durable Object — KV is eventually consistent but adequate for
 * anti-abuse throttling of downloads.
 */
export async function rateLimit(
  kv: KVNamespace,
  key: string,
  limit: number,
  windowSec: number,
): Promise<{ allowed: boolean; remaining: number; resetIn: number }> {
  const windowId = Math.floor(Date.now() / 1000 / windowSec);
  const k = `rl:${key}:${windowId}`;
  const raw = await kv.get(k);
  const count = raw ? parseInt(raw, 10) || 0 : 0;
  if (count >= limit) {
    const resetIn = windowSec - (Math.floor(Date.now() / 1000) % windowSec);
    return { allowed: false, remaining: 0, resetIn };
  }
  await kv.put(k, String(count + 1), { expirationTtl: windowSec * 2 });
  return {
    allowed: true,
    remaining: Math.max(0, limit - count - 1),
    resetIn: windowSec - (Math.floor(Date.now() / 1000) % windowSec),
  };
}
