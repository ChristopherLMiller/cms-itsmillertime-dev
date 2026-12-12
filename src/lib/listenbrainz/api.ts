import { getTrustedOrigins } from '@/lib/auth/trustedOrigins';
import { decryptSecret } from '@/lib/settings-encryption';
import type { PayloadRequest } from 'payload';
import { headersWithCors } from 'payload';

/**
 * Shared plumbing for the public ListenBrainz endpoints (now playing, recent
 * listens, stats): config, upstream calls, CORS and the KV cache.
 */

const API_BASE = 'https://api.listenbrainz.org/1';
const UPSTREAM_TIMEOUT_MS = 8000;

export type ListenBrainzConfig = { username: string; token: string };

export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
  ) {
    super(`ListenBrainz ${path} responded ${status}`);
    this.name = 'UpstreamError';
  }
}

/** No ListenBrainz username in Site Settings or env. */
export class NotConfiguredError extends Error {
  constructor() {
    super('ListenBrainz username is not configured');
    this.name = 'NotConfiguredError';
  }
}

/**
 * Username (and optional user token) from Site Settings → ListenBrainz, falling
 * back to LISTENBRAINZ_USERNAME / LISTENBRAINZ_TOKEN.
 */
export async function loadConfig(req: PayloadRequest): Promise<ListenBrainzConfig> {
  let username = '';
  let token = '';
  try {
    const settings = await req.payload.findGlobal({
      slug: 'site-settings',
      overrideAccess: true,
      depth: 0,
    });
    username = settings?.listenbrainz?.username?.trim() ?? '';
    const stored = settings?.listenbrainz?.token?.trim() ?? '';
    token = stored ? decryptSecret(stored) : '';
  } catch (error) {
    console.error('ListenBrainz: could not read site settings:', error);
  }
  return {
    username: username || process.env.LISTENBRAINZ_USERNAME?.trim() || '',
    token: token || process.env.LISTENBRAINZ_TOKEN?.trim() || '',
  };
}

/** GET from the ListenBrainz API. 204 (e.g. stats not calculated yet) returns null. */
export async function getJson(path: string, token: string): Promise<unknown> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Token ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    headers,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (res.status === 204) return null;
  if (!res.ok) throw new UpstreamError(res.status, path.split('?')[0]);
  return res.json();
}

function normalizeOrigin(o: string): string {
  return o.replace(/\/$/, '');
}

function corsOriginFor(req: PayloadRequest): string | null {
  const origin = req.headers.get('origin');
  if (!origin) return null;
  // PayloadRequest is Request-like; trustedOrigins only needs headers/url.
  const allowed = getTrustedOrigins(req as unknown as Request);
  const n = normalizeOrigin(origin);
  for (const a of allowed) {
    if (normalizeOrigin(a) === n) return origin;
  }
  return null;
}

/**
 * JSON response with Payload's CORS headers, upgrading Allow-Origin when the
 * request Origin is a trusted / *.itsmillertime.dev preview host.
 */
export function jsonWithCors(
  req: PayloadRequest,
  data: unknown,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = headersWithCors({ headers: new Headers(extraHeaders), req });
  const cors = corsOriginFor(req);
  if (cors) {
    headers.set('Access-Control-Allow-Origin', cors);
    headers.set('Vary', 'Origin');
  }
  return Response.json(data, { status, headers });
}

type CacheEntry<T> = { data: T; fetchedAt: number };

export type CachedOptions<T> = {
  key: string;
  /** Cached data younger than this is served without calling upstream. */
  freshMs: number;
  /** On an upstream error, cached data younger than this is served instead. */
  staleMaxMs: number;
  /** Cache-Control for a fresh response. */
  cacheControl: string;
  /** Body of the error response (502, or 503 when not configured). */
  empty: unknown;
  load: (config: ListenBrainzConfig) => Promise<T>;
};

/** Serves `load` through the Redis KV cache, with CORS and stale-on-error. */
export async function cachedResponse<T>(
  req: PayloadRequest,
  { key, freshMs, staleMaxMs, cacheControl, empty, load }: CachedOptions<T>,
): Promise<Response> {
  const kv = req.payload.kv;
  const now = Date.now();

  let cached: CacheEntry<T> | null = null;
  try {
    cached = (await kv.get(key)) as CacheEntry<T> | null;
  } catch (error) {
    console.error(`ListenBrainz: cache read failed (${key}):`, error);
  }

  if (cached && now - cached.fetchedAt < freshMs) {
    return jsonWithCors(req, cached.data, 200, {
      'Cache-Control': cacheControl,
      'X-Cache-State': 'hit',
    });
  }

  const config = await loadConfig(req);
  if (!config.username) return jsonWithCors(req, empty, 503);

  try {
    const data = await load(config);
    try {
      await kv.set(key, { data, fetchedAt: Date.now() } satisfies CacheEntry<T>);
    } catch (error) {
      console.error(`ListenBrainz: cache write failed (${key}):`, error);
    }
    return jsonWithCors(req, data, 200, {
      'Cache-Control': cacheControl,
      'X-Cache-State': 'miss',
    });
  } catch (error) {
    console.error(`ListenBrainz: upstream request failed (${key}):`, error);
    if (cached && now - cached.fetchedAt < staleMaxMs) {
      return jsonWithCors(req, cached.data, 200, {
        'Cache-Control': 'public, max-age=0, stale-while-revalidate=60',
        'X-Cache-State': 'stale-error',
      });
    }
    return jsonWithCors(req, empty, 502);
  }
}

type ImageCacheEntry = { image: string | null; fetchedAt: number };
const IMAGE_FOUND_MS = 30 * 24 * 60 * 60 * 1000;
/** An item with no image found is looked up again after this. */
const IMAGE_MISSING_MS = 24 * 60 * 60 * 1000;

/** An image URL (album art, artist photo) cached in KV: 30 days when found, 1 day when not. */
export async function cachedImage(
  req: PayloadRequest,
  key: string,
  lookup: () => Promise<string | null>,
): Promise<string | null> {
  const kv = req.payload.kv;
  try {
    const cached = (await kv.get(key)) as ImageCacheEntry | null;
    const ttl = cached?.image ? IMAGE_FOUND_MS : IMAGE_MISSING_MS;
    if (cached && Date.now() - cached.fetchedAt < ttl) return cached.image;
  } catch (error) {
    console.error('ListenBrainz: image cache read failed:', error);
  }

  const image = await lookup();
  try {
    await kv.set(key, { image, fetchedAt: Date.now() } satisfies ImageCacheEntry);
  } catch (error) {
    console.error('ListenBrainz: image cache write failed:', error);
  }
  return image;
}

/** Maps with at most `limit` calls in flight, so artwork lookups stay inside catalog rate limits. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
