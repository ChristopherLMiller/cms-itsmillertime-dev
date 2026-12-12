import { cachedResponse, getJson, mapLimit, type ListenBrainzConfig } from '@/lib/listenbrainz/api';
import { albumImage, artistImage, listenImage, trackImage } from '@/lib/listenbrainz/images';
import {
  normalizeListen,
  type ListenRaw,
  type NowPlayingTrack,
} from '@/lib/listenbrainz/parseListens';
import {
  isStatsRange,
  parseActivity,
  parseAlbums,
  parseArtists,
  parseHourly,
  parseListenCount,
  parseTracks,
  rangeStart,
  type RawEntry,
  type StatsEntry,
  type StatsRange,
  type StatsResponse,
  type TopList,
} from '@/lib/listenbrainz/stats';
import type { PayloadRequest } from 'payload';

/**
 * Public ListenBrainz listening history and stats, with Redis KV cache.
 *   GET /api/listenbrainz/recent?count=25
 *   GET /api/listenbrainz/stats?range=this_week|this_month|this_year|all_time
 *
 * ListenBrainz recalculates stats about once a day, and a range it has not
 * calculated yet comes back as null lists rather than an error.
 */

/** Concurrent artwork lookups; keeps first (uncached) loads inside Deezer's rate limit. */
const ART_CONCURRENCY = 4;
const RECENT_DEFAULT = 25;
const RECENT_MAX = 100;
const TOP_ARTISTS = 10;
const TOP_ALBUMS = 12;
const TOP_TRACKS = 10;

/** Time zone for the hour-of-day chart. */
function timeZone(): string {
  const tz = process.env.LISTENBRAINZ_TIMEZONE?.trim() || 'America/New_York';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

export type RecentListen = NowPlayingTrack & {
  /** Unix seconds. */
  listenedAt: number | null;
};

export type RecentResponse = {
  totalListens: number | null;
  /** Unix seconds of the oldest listen on record. */
  firstListenAt: number | null;
  listens: RecentListen[];
};

async function fetchRecent(
  req: PayloadRequest,
  { username, token }: ListenBrainzConfig,
  count: number,
): Promise<RecentResponse> {
  const user = encodeURIComponent(username);
  const [listensBody, countBody] = await Promise.all([
    getJson(`/user/${user}/listens?count=${count}`, token),
    getJson(`/user/${user}/listen-count`, token),
  ]);
  const payload = (
    listensBody as { payload?: { listens?: unknown; oldest_listen_ts?: unknown } } | null
  )?.payload;
  const raw = Array.isArray(payload?.listens) ? (payload.listens as ListenRaw[]) : [];

  const listens = (
    await mapLimit(raw, ART_CONCURRENCY, async (listen): Promise<RecentListen | null> => {
      const track = normalizeListen(listen, await listenImage(req, listen, token));
      if (!track) return null;
      const at = listen.listened_at;
      return { ...track, listenedAt: typeof at === 'number' ? at : null };
    })
  ).filter((l): l is RecentListen => l !== null);

  const oldest = payload?.oldest_listen_ts;
  return {
    totalListens: parseListenCount(countBody),
    firstListenAt: typeof oldest === 'number' && oldest > 0 ? oldest : null,
    listens,
  };
}

async function withImages(
  top: TopList,
  image: (entry: RawEntry) => Promise<string | null>,
): Promise<StatsEntry[] | null> {
  if (!top) return null;
  return mapLimit(top.entries, ART_CONCURRENCY, async (raw): Promise<StatsEntry> => {
    const { caaImage: _caaImage, ...entry } = raw;
    return { ...entry, image: await image(raw) };
  });
}

async function fetchStats(
  req: PayloadRequest,
  { username, token }: ListenBrainzConfig,
  range: StatsRange,
): Promise<StatsResponse> {
  const user = encodeURIComponent(username);
  const stat = (name: string, count?: number) =>
    getJson(`/stats/user/${user}/${name}?range=${range}${count ? `&count=${count}` : ''}`, token);

  const [artistsBody, albumsBody, tracksBody, activityBody, dailyBody, countBody] =
    await Promise.all([
      stat('artists', TOP_ARTISTS),
      stat('release-groups', TOP_ALBUMS),
      stat('recordings', TOP_TRACKS),
      stat('listening-activity'),
      stat('daily-activity'),
      getJson(`/user/${user}/listen-count`, token),
    ]);

  const artistsTop = parseArtists(artistsBody);
  const albumsTop = parseAlbums(albumsBody);
  const tracksTop = parseTracks(tracksBody);
  const activity = parseActivity(activityBody, rangeStart(range));
  const tz = timeZone();

  const [artists, albums, tracks] = await Promise.all([
    withImages(artistsTop, (e) => artistImage(req, e.name)),
    withImages(albumsTop, (e) => albumImage(req, e)),
    withImages(tracksTop, (e) => trackImage(req, e)),
  ]);

  return {
    range,
    fromTs: activity?.fromTs ?? null,
    toTs: activity?.toTs ?? null,
    lastUpdated: activity?.lastUpdated ?? null,
    totalListens: parseListenCount(countBody),
    listenCount: activity?.listenCount ?? null,
    previousListenCount: activity?.previousListenCount ?? null,
    artistCount: artistsTop?.total ?? null,
    albumCount: albumsTop?.total ?? null,
    trackCount: tracksTop?.total ?? null,
    artists,
    albums,
    tracks,
    activity: activity?.current ?? null,
    hourly: parseHourly(dailyBody, tz),
    timeZone: tz,
  };
}

export function listenbrainzRecentHandler(req: PayloadRequest): Promise<Response> {
  const param = new URL(req.url ?? '', 'http://localhost').searchParams.get('count');
  const requested = param === null ? NaN : Number(param);
  const count = Number.isInteger(requested)
    ? Math.min(Math.max(requested, 1), RECENT_MAX)
    : RECENT_DEFAULT;
  return cachedResponse(req, {
    key: `payload:listenbrainz:v1:recent:${count}`,
    freshMs: 60 * 1000,
    staleMaxMs: 60 * 60 * 1000,
    cacheControl: 'public, max-age=30, stale-while-revalidate=120',
    empty: { totalListens: null, firstListenAt: null, listens: [] } satisfies RecentResponse,
    load: (config) => fetchRecent(req, config, count),
  });
}

export function listenbrainzStatsHandler(req: PayloadRequest): Promise<Response> {
  const param = new URL(req.url ?? '', 'http://localhost').searchParams.get('range');
  const range: StatsRange = isStatsRange(param) ? param : 'this_month';
  return cachedResponse(req, {
    key: `payload:listenbrainz:v1:stats:${range}`,
    freshMs: 60 * 60 * 1000,
    staleMaxMs: 24 * 60 * 60 * 1000,
    cacheControl: 'public, max-age=300, stale-while-revalidate=3600',
    empty: { range, error: true },
    load: (config) => fetchStats(req, config, range),
  });
}
