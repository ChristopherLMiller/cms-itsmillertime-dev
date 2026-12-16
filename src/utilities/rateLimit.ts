import type { PayloadRequest } from 'payload';
import { redis } from '@/lib/music-assistant/redis';

/**
 * Per-address limit for the public form endpoints, shared by every container through Redis.
 * The site limits each visitor itself and calls from one address, so this limit is for all of
 * its visitors together and stays well above the site's.
 */
const LIMIT = 30;
const WINDOW_SECONDS = 60 * 60;

/** Behind Cloudflare the last proxy is the same for everyone; prefer the address it reports. */
function clientAddress(headers: Headers): string {
  return (
    headers.get('cf-connecting-ip')?.trim() ||
    headers.get('x-forwarded-for')?.split(',').pop()?.trim() ||
    'unknown'
  );
}

/** A 429 response when the caller is over the limit, otherwise null. */
export async function limitFormSubmissions(
  req: Pick<PayloadRequest, 'headers'>,
  form: string,
): Promise<Response | null> {
  const key = `rate-limit:v1:${form}:${clientAddress(req.headers)}`;
  try {
    // NX keeps the first request's expiry, so the window ends on time.
    const results = await redis()
      .multi()
      .set(key, 0, 'EX', WINDOW_SECONDS, 'NX')
      .incr(key)
      .ttl(key)
      .exec();
    const count = Number(results?.[1]?.[1] ?? 0);
    if (count <= LIMIT) return null;
    const retryAfter = Math.max(1, Number(results?.[2]?.[1] ?? WINDOW_SECONDS));
    return Response.json(
      { error: 'Too many requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    );
  } catch (err) {
    // Losing a visitor's message is worse than missing the limit while Redis is down.
    console.error('[rate-limit]', err);
    return null;
  }
}
