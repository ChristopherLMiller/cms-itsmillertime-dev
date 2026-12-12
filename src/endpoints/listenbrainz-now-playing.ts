import { cachedResponse, getJson, type ListenBrainzConfig } from '@/lib/listenbrainz/api';
import { listenImage } from '@/lib/listenbrainz/images';
import {
  firstListen,
  normalizeListen,
  type NowPlayingResponse,
} from '@/lib/listenbrainz/parseListens';
import type { PayloadRequest } from 'payload';

/**
 * Public ListenBrainz now-playing proxy with Redis KV cache.
 *   GET /api/listenbrainz/now-playing
 *
 * The track playing now, else the most recent listen. Config, CORS and caching
 * live in lib/listenbrainz/api; album art in lib/listenbrainz/images.
 */

const CACHE_KEY = 'payload:listenbrainz:v1:now-playing';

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

  const track = normalizeListen(listen, await listenImage(req, listen, token));
  return { isPlaying: isPlaying && Boolean(track), track };
}

export function listenbrainzNowPlayingHandler(req: PayloadRequest): Promise<Response> {
  return cachedResponse(req, {
    key: CACHE_KEY,
    // Short, so the site's live poller (every 5s while playing) sees track changes promptly.
    // The site polls on behalf of all visitors, so ListenBrainz still sees few requests.
    freshMs: 4 * 1000,
    staleMaxMs: 10 * 60 * 1000,
    cacheControl: 'public, max-age=4, stale-while-revalidate=30',
    empty: { isPlaying: false, track: null } satisfies NowPlayingResponse,
    load: (config) => fetchNowPlaying(req, config),
  });
}
