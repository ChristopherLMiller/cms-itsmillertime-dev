import { getTrustedOrigins } from '@/lib/auth/trustedOrigins';
import { findArtwork, normalizeTitle } from '@/lib/listenbrainz/artwork';
import {
  coverArtFromListen,
  coverArtUrl,
  firstListen,
  normalizeListen,
  type CoverArtRef,
  type ListenRaw,
  type NowPlayingResponse,
} from '@/lib/listenbrainz/parseListens';
import { decryptSecret } from '@/lib/settings-encryption';
import type { PayloadRequest } from 'payload';
import { headersWithCors } from 'payload';

/**
 * Public ListenBrainz now-playing proxy with Redis KV cache.
 *   GET /api/listenbrainz/now-playing
 *
 * Reads the username (and optional user token) from Site Settings → ListenBrainz,
 * falling back to LISTENBRAINZ_USERNAME / LISTENBRAINZ_TOKEN. Public profiles
 * need no token.
 *
 * Album art comes from Deezer / iTunes (see lib/listenbrainz/artwork), cached
 * per track; Cover Art Archive via ListenBrainz's MusicBrainz mapping is the
 * fallback (with a token, also for listens that carry no MusicBrainz release).
 *
 * CORS: uses Payload `headersWithCors`, then upgrades Allow-Origin when the
 * request Origin is a trusted / *.itsmillertime.dev preview host.
 */

const API_BASE = 'https://api.listenbrainz.org/1';
const CACHE_KEY = 'payload:listenbrainz:v1:now-playing';
const FRESH_MS = 30 * 1000;
/** On an upstream error, a cached result older than this is not served. */
const STALE_MAX_MS = 10 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 5000;
const ART_CACHE_PREFIX = 'payload:listenbrainz:v1:art:';
const ART_FOUND_MS = 30 * 24 * 60 * 60 * 1000;
/** A track with no art found is looked up again after this. */
const ART_MISSING_MS = 24 * 60 * 60 * 1000;

type ArtCacheEntry = { image: string | null; fetchedAt: number };

type CacheEntry = {
  data: NowPlayingResponse;
  fetchedAt: number;
};

type ListenBrainzConfig = { username: string; token: string };

class UpstreamError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
  ) {
    super(`ListenBrainz ${path} responded ${status}`);
    this.name = 'UpstreamError';
  }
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

function applyCors(req: PayloadRequest, headers: Headers): Headers {
  const withPayload = headersWithCors({ headers, req });
  const cors = corsOriginFor(req);
  if (cors) {
    withPayload.set('Access-Control-Allow-Origin', cors);
    withPayload.set('Vary', 'Origin');
  }
  return withPayload;
}

function jsonWithCors(
  req: PayloadRequest,
  data: NowPlayingResponse,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(data, {
    status,
    headers: applyCors(req, new Headers(extraHeaders)),
  });
}

async function loadConfig(req: PayloadRequest): Promise<ListenBrainzConfig> {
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
    console.error('ListenBrainz now-playing: could not read site settings:', error);
  }
  return {
    username: username || process.env.LISTENBRAINZ_USERNAME?.trim() || '',
    token: token || process.env.LISTENBRAINZ_TOKEN?.trim() || '',
  };
}

async function getJson(path: string, token: string): Promise<unknown> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Token ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    headers,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!res.ok) throw new UpstreamError(res.status, path.split('?')[0]);
  return res.json();
}

/** Needs a token. Best effort: a miss or error just leaves the track without art. */
async function lookupCoverArt(listen: ListenRaw, token: string): Promise<CoverArtRef | null> {
  const meta = listen.track_metadata;
  if (!token || !meta?.artist_name || !meta.track_name) return null;
  const params = new URLSearchParams({
    artist_name: meta.artist_name,
    recording_name: meta.track_name,
  });
  if (meta.release_name) params.set('release_name', meta.release_name);
  try {
    const body = (await getJson(`/metadata/lookup/?${params}`, token)) as {
      caa_id?: unknown;
      caa_release_mbid?: unknown;
    } | null;
    const releaseMbid = typeof body?.caa_release_mbid === 'string' ? body.caa_release_mbid : '';
    if (!releaseMbid) return null;
    return {
      releaseMbid,
      caaId: typeof body?.caa_id === 'number' ? body.caa_id : undefined,
    };
  } catch (error) {
    console.warn('ListenBrainz now-playing: cover art lookup failed:', error);
    return null;
  }
}

/** ListenBrainz's own cover art: the listen's MusicBrainz release, else a metadata lookup. */
async function coverArtArchiveImage(listen: ListenRaw, token: string): Promise<string | null> {
  const art = coverArtFromListen(listen) ?? (await lookupCoverArt(listen, token));
  return art ? coverArtUrl(art) : null;
}

/** Album art for a listen, cached in KV per artist / album / track. */
async function artworkFor(
  req: PayloadRequest,
  listen: ListenRaw,
  token: string,
): Promise<string | null> {
  const meta = listen.track_metadata;
  const artist = meta?.artist_name?.trim() ?? '';
  const track = meta?.track_name?.trim() ?? '';
  const album = meta?.release_name?.trim() || null;
  const key = `${ART_CACHE_PREFIX}${[artist, album ?? '', track].map(normalizeTitle).join('|')}`;
  const kv = req.payload.kv;

  try {
    const cached = (await kv.get(key)) as ArtCacheEntry | null;
    const ttl = cached?.image ? ART_FOUND_MS : ART_MISSING_MS;
    if (cached && Date.now() - cached.fetchedAt < ttl) return cached.image;
  } catch (error) {
    console.error('ListenBrainz now-playing: art cache read failed:', error);
  }

  const image =
    (await findArtwork({ artist, track, album })) ?? (await coverArtArchiveImage(listen, token));
  try {
    await kv.set(key, { image, fetchedAt: Date.now() } satisfies ArtCacheEntry);
  } catch (error) {
    console.error('ListenBrainz now-playing: art cache write failed:', error);
  }
  return image;
}

async function fetchNowPlaying(
  req: PayloadRequest,
  { username, token }: ListenBrainzConfig,
): Promise<NowPlayingResponse> {
  const user = encodeURIComponent(username);

  let listen = firstListen(await getJson(`/user/${user}/playing-now`, token));
  const isPlaying = Boolean(listen);
  if (!listen) {
    listen = firstListen(await getJson(`/user/${user}/listens?count=1`, token));
  }
  if (!listen) return { isPlaying: false, track: null };

  const track = normalizeListen(listen, await artworkFor(req, listen, token));
  return { isPlaying: isPlaying && Boolean(track), track };
}

export async function listenbrainzNowPlayingHandler(req: PayloadRequest): Promise<Response> {
  const empty: NowPlayingResponse = { isPlaying: false, track: null };
  const kv = req.payload.kv;
  const now = Date.now();

  let cached: CacheEntry | null = null;
  try {
    cached = (await kv.get(CACHE_KEY)) as CacheEntry | null;
  } catch (error) {
    console.error('ListenBrainz now-playing: cache read failed:', error);
  }

  if (cached && now - cached.fetchedAt < FRESH_MS) {
    return jsonWithCors(req, cached.data, 200, {
      'Cache-Control': 'public, max-age=15, stale-while-revalidate=60',
      'X-Cache-State': 'hit',
    });
  }

  const config = await loadConfig(req);
  if (!config.username) {
    return jsonWithCors(req, empty, 503);
  }

  try {
    const data = await fetchNowPlaying(req, config);
    try {
      await kv.set(CACHE_KEY, { data, fetchedAt: Date.now() } satisfies CacheEntry);
    } catch (error) {
      console.error('ListenBrainz now-playing: cache write failed:', error);
    }
    return jsonWithCors(req, data, 200, {
      'Cache-Control': 'public, max-age=15, stale-while-revalidate=60',
      'X-Cache-State': 'miss',
    });
  } catch (error) {
    console.error('ListenBrainz now-playing: upstream request failed:', error);
    if (cached && now - cached.fetchedAt < STALE_MAX_MS) {
      return jsonWithCors(req, cached.data, 200, {
        'Cache-Control': 'public, max-age=0, stale-while-revalidate=60',
        'X-Cache-State': 'stale-error',
      });
    }
    return jsonWithCors(req, empty, 502);
  }
}
