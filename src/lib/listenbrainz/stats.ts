/**
 * Parsers for ListenBrainz's user stats endpoints (/1/stats/user/:user/…),
 * shaped for the listening page and the admin view. Images are filled in by
 * the endpoint; parsing never makes network calls.
 */

export const STATS_RANGES = ['this_week', 'this_month', 'this_year', 'all_time'] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

export function isStatsRange(value: unknown): value is StatsRange {
  return typeof value === 'string' && (STATS_RANGES as readonly string[]).includes(value);
}

/** One row of a top-N list. `artist` is empty for an artist row. */
export type StatsEntry = {
  name: string;
  artist: string;
  album: string | null;
  url: string;
  count: number;
  image: string | null;
};

export type ActivityBucket = { label: string; fromTs: number; toTs: number; count: number };

export type StatsResponse = {
  range: StatsRange;
  /** Unix seconds; null when ListenBrainz has not calculated this range yet. */
  fromTs: number | null;
  toTs: number | null;
  lastUpdated: number | null;
  /** All-time listen count. */
  totalListens: number | null;
  /** Listens in this range, and in the period before it (for comparison). */
  listenCount: number | null;
  previousListenCount: number | null;
  artistCount: number | null;
  albumCount: number | null;
  trackCount: number | null;
  /** Each list is null when ListenBrainz has no stats for the range yet. */
  artists: StatsEntry[] | null;
  albums: StatsEntry[] | null;
  tracks: StatsEntry[] | null;
  activity: ActivityBucket[] | null;
  /** Listens by [weekday Mon=0…Sun=6][hour 0–23], in `timeZone`. */
  hourly: number[][] | null;
  timeZone: string;
};

/** Raw entries keep what the endpoint needs to look up art. */
export type RawEntry = StatsEntry & {
  /** Cover Art Archive URL from ListenBrainz's mapping, the art fallback. */
  caaImage: string | null;
};

const MBID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mbid(value: unknown): string | null {
  return typeof value === 'string' && MBID_RE.test(value.trim())
    ? value.trim().toLowerCase()
    : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function payloadOf(body: unknown): Record<string, unknown> | null {
  const payload = (body as { payload?: unknown } | null)?.payload;
  return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
}

function list(payload: Record<string, unknown> | null, key: string): Record<string, unknown>[] {
  const value = payload?.[key];
  return Array.isArray(value)
    ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object')
    : [];
}

type SearchType = 'artist' | 'release_group' | 'recording';

/** MusicBrainz advanced search, for items ListenBrainz could not map to an MBID. */
export function musicbrainzSearch(type: SearchType, name: string, artist = ''): string {
  const quote = (v: string) => `"${v.replace(/["\\]/g, '')}"`;
  const field = type === 'release_group' ? 'releasegroup' : type;
  const query = artist
    ? `${field}:${quote(name)} AND artist:${quote(artist)}`
    : `${field}:${quote(name)}`;
  return `https://musicbrainz.org/search?${new URLSearchParams({ query, type, method: 'advanced' })}`;
}

function caaImage(row: Record<string, unknown>): string | null {
  const release = mbid(row.caa_release_mbid);
  const id = num(row.caa_id);
  return release && id ? `https://coverartarchive.org/release/${release}/${id}-250.jpg` : null;
}

export type TopList = { entries: RawEntry[]; total: number | null } | null;

/** /stats/user/:user/artists */
export function parseArtists(body: unknown): TopList {
  const payload = payloadOf(body);
  if (!payload) return null;
  const entries = list(payload, 'artists').flatMap((row): RawEntry[] => {
    const name = text(row.artist_name);
    if (!name) return [];
    const id = mbid(row.artist_mbid);
    return [
      {
        name,
        artist: '',
        album: null,
        url: id ? `https://musicbrainz.org/artist/${id}` : musicbrainzSearch('artist', name),
        count: num(row.listen_count) ?? 0,
        image: null,
        caaImage: null,
      },
    ];
  });
  return { entries, total: num(payload.total_artist_count) };
}

/** /stats/user/:user/release-groups */
export function parseAlbums(body: unknown): TopList {
  const payload = payloadOf(body);
  if (!payload) return null;
  const entries = list(payload, 'release_groups').flatMap((row): RawEntry[] => {
    const name = text(row.release_group_name);
    if (!name) return [];
    const artist = text(row.artist_name);
    const id = mbid(row.release_group_mbid);
    return [
      {
        name,
        artist,
        album: name,
        url: id
          ? `https://musicbrainz.org/release-group/${id}`
          : musicbrainzSearch('release_group', name, artist),
        count: num(row.listen_count) ?? 0,
        image: null,
        caaImage: caaImage(row),
      },
    ];
  });
  return { entries, total: num(payload.total_release_group_count) };
}

/** /stats/user/:user/recordings */
export function parseTracks(body: unknown): TopList {
  const payload = payloadOf(body);
  if (!payload) return null;
  const entries = list(payload, 'recordings').flatMap((row): RawEntry[] => {
    const name = text(row.track_name);
    if (!name) return [];
    const artist = text(row.artist_name);
    const id = mbid(row.recording_mbid);
    return [
      {
        name,
        artist,
        album: text(row.release_name) || null,
        url: id
          ? `https://musicbrainz.org/recording/${id}`
          : musicbrainzSearch('recording', name, artist),
        count: num(row.listen_count) ?? 0,
        image: null,
        caaImage: caaImage(row),
      },
    ];
  });
  return { entries, total: num(payload.total_recording_count) };
}

export type ParsedActivity = {
  fromTs: number | null;
  toTs: number | null;
  lastUpdated: number | null;
  current: ActivityBucket[];
  listenCount: number;
  previousListenCount: number | null;
} | null;

/**
 * Start (Unix seconds, UTC like ListenBrainz) of the range that contains `now`:
 * Monday for this_week, the 1st for this_month, January 1 for this_year.
 */
export function rangeStart(range: StatsRange, now = new Date()): number | null {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  switch (range) {
    case 'this_week': {
      const sinceMonday = (now.getUTCDay() + 6) % 7;
      return Date.UTC(y, m, d - sinceMonday) / 1000;
    }
    case 'this_month':
      return Date.UTC(y, m, 1) / 1000;
    case 'this_year':
      return Date.UTC(y, 0, 1) / 1000;
    case 'all_time':
      return null;
  }
}

/**
 * /stats/user/:user/listening-activity. ListenBrainz also returns the period
 * before the range (last week for this_week, …), and its `from_ts` is the start
 * of that earlier period; buckets before `start` only feed the comparison count.
 */
export function parseActivity(body: unknown, start: number | null): ParsedActivity {
  const payload = payloadOf(body);
  if (!payload) return null;
  const buckets = list(payload, 'listening_activity').flatMap((row): ActivityBucket[] => {
    const from = num(row.from_ts);
    const to = num(row.to_ts);
    if (from === null || to === null) return [];
    return [
      { label: text(row.time_range), fromTs: from, toTs: to, count: num(row.listen_count) ?? 0 },
    ];
  });
  const current = start === null ? buckets : buckets.filter((b) => b.fromTs >= start);
  const previous = start === null ? [] : buckets.filter((b) => b.fromTs < start);
  const sum = (bs: ActivityBucket[]) => bs.reduce((total, b) => total + b.count, 0);
  return {
    fromTs: start ?? num(payload.from_ts),
    toTs: num(payload.to_ts),
    lastUpdated: num(payload.last_updated),
    current,
    listenCount: sum(current),
    previousListenCount: previous.length ? sum(previous) : null,
  };
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Hours a time zone is ahead of UTC right now (negative west of UTC). */
export function utcOffsetHours(timeZone: string, at = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return Math.round((local - at.getTime()) / 3_600_000);
}

/**
 * /stats/user/:user/daily-activity, which ListenBrainz buckets in UTC, as a
 * [weekday][hour] grid shifted into `timeZone` (at its current UTC offset).
 */
export function parseHourly(body: unknown, timeZone: string): number[][] | null {
  const payload = payloadOf(body);
  const daily = payload?.daily_activity;
  if (!daily || typeof daily !== 'object') return null;
  const offset = utcOffsetHours(timeZone);
  const grid = WEEKDAYS.map(() => new Array<number>(24).fill(0));
  WEEKDAYS.forEach((day, dayIndex) => {
    const hours = (daily as Record<string, unknown>)[day];
    if (!Array.isArray(hours)) return;
    for (const row of hours) {
      const hour = num((row as { hour?: unknown })?.hour);
      const count = num((row as { listen_count?: unknown })?.listen_count) ?? 0;
      if (hour === null || hour < 0 || hour > 23) continue;
      const slot = (((dayIndex * 24 + hour + offset) % 168) + 168) % 168;
      grid[Math.floor(slot / 24)][slot % 24] += count;
    }
  });
  return grid;
}

/** /user/:user/listen-count */
export function parseListenCount(body: unknown): number | null {
  return num(payloadOf(body)?.count);
}
