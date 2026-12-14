import { publicImageUrl, storeTrackArtwork } from '@/lib/music-assistant/artwork';
import { NOW_PLAYING_CHANNEL, redis } from '@/lib/music-assistant/redis';
import type { MaEvent, MaTrack } from '@/lib/music-assistant/types';

/**
 * Live "now playing" from Music Assistant webhooks, kept in Redis.
 *
 * MA never replays the current state (spec 2.3), so the last state each player
 * was sent is the only record of it. One hash field per player, keyed on
 * (server_id, player.id). Each change is published so SSE clients on every
 * container get it.
 */

const STATE_KEY = 'music-assistant:v1:now-playing';
const SEEN_PREFIX = 'music-assistant:v1:event:';
const SEEN_TTL_SECONDS = 24 * 60 * 60;
/** A "playing" track this long past its end with no new event has stopped (MA restart, lost event). */
const ENDED_GRACE_SECONDS = 30;

export type PlaybackState = 'playing' | 'paused' | 'idle' | 'unknown';

export type NowPlayingTrack = {
  title: string;
  version: string | null;
  artist: string | null;
  artists: string[];
  album: string | null;
  /** `track`, `radio`, `podcast_episode`, `audiobook`, … */
  mediaType: string;
  uri: string;
  queueItemId: string;
  /** Seconds; null for live streams. */
  duration: number | null;
  /** Seconds, as of `positionAt`. */
  position: number;
  /** Unix seconds. */
  positionAt: number;
  /** Unix seconds when position 0 was reached; progress is `now - startedAt` while playing. */
  startedAt: number;
  endsAt: number | null;
  /** Loadable from any browser: stored embedded art, or the provider's public URL. */
  imageUrl: string | null;
  /** Station name for radio. */
  station: string | null;
};

export type NowPlayingPlayer = {
  id: string;
  name: string;
  state: PlaybackState;
  powered: boolean | null;
  track: NowPlayingTrack | null;
  /** Unix seconds of the last event applied. */
  updatedAt: number;
};

export type NowPlayingSnapshot = {
  isPlaying: boolean;
  /** The player playing most recently, else the one that last played something. */
  current: NowPlayingPlayer | null;
  players: NowPlayingPlayer[];
};

type Stored = NowPlayingPlayer & { key: string };

const STATES = new Set<PlaybackState>(['playing', 'paused', 'idle', 'unknown']);

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v : null;
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function toTrack(track: MaTrack, at: number, imageUrl: string | null): NowPlayingTrack {
  const position = num(track.position) ?? 0;
  const duration = num(track.duration);
  return {
    title: str(track.name) ?? '',
    version: str(track.version),
    artist: str(track.artist),
    artists: Array.isArray(track.artists)
      ? track.artists.filter((a): a is string => typeof a === 'string')
      : [],
    album: str(track.album),
    mediaType: str(track.media_type) ?? 'unknown',
    uri: str(track.uri) ?? '',
    queueItemId: str(track.queue_item_id) ?? '',
    duration: duration || null,
    position,
    positionAt: at,
    startedAt: num(track.started_at) ?? at - position,
    endsAt: num(track.ends_at),
    imageUrl,
    station: str(track.stream?.station),
  };
}

function trackState(track: MaTrack): PlaybackState {
  return STATES.has(track.state) ? track.state : 'unknown';
}

/** Applies an event to its player's stored state. Null when it changes nothing. */
async function apply(prev: Stored | null, key: string, event: MaEvent): Promise<Stored | null> {
  const player = event.player!;
  const at = num(event.timestamp) ?? Date.now() / 1000;
  // Agents send in order, but never let an older event overwrite a newer one.
  if (prev && prev.updatedAt > at) return null;

  const base: Stored = prev ?? {
    key,
    id: player.id,
    name: player.name,
    state: 'unknown',
    powered: null,
    track: null,
    updatedAt: at,
  };
  const next: Stored = { ...base, id: player.id, name: str(player.name) ?? base.name, updatedAt: at };

  switch (event.event) {
    case 'track_changed':
    case 'playback_state_changed':
    case 'seek': {
      if (!event.track) return null;
      // Same item and same art: reuse the stored URL without touching R2.
      const sameItem = prev?.track?.queueItemId === event.track.queue_item_id;
      const stored = await storeTrackArtwork(
        event.track,
        sameItem ? (prev?.track?.imageUrl ?? null) : null,
      );
      next.track = toTrack(event.track, at, publicImageUrl(event.track, stored));
      next.state = trackState(event.track);
      if (next.state === 'playing') next.powered = true;
      return next;
    }
    case 'queue_ended':
      next.state = 'idle';
      return next;
    case 'power_changed': {
      const powered = event.data?.powered;
      if (typeof powered !== 'boolean') return null;
      next.powered = powered;
      if (!powered) next.state = 'idle';
      return next;
    }
    default:
      return null;
  }
}

/** Events that change the now-playing state. */
export const STATE_EVENTS = new Set([
  'track_changed',
  'playback_state_changed',
  'seek',
  'queue_ended',
  'power_changed',
]);

/** Whether this event id was already applied (at-least-once delivery). */
export async function alreadySeen(eventId: string): Promise<boolean> {
  return (await redis().exists(`${SEEN_PREFIX}${eventId}`)) === 1;
}

export async function markSeen(eventId: string): Promise<void> {
  await redis().set(`${SEEN_PREFIX}${eventId}`, '1', 'EX', SEEN_TTL_SECONDS);
}

/** Applies a state event and publishes the new snapshot. Idempotent. */
export async function updateNowPlaying(event: MaEvent): Promise<void> {
  if (!event.player?.id) return;
  const key = `${event.server_id}:${event.player.id}`;
  const raw = await redis().hget(STATE_KEY, key);
  const prev = raw ? (JSON.parse(raw) as Stored) : null;

  const next = await apply(prev, key, event);
  if (!next) return;
  await redis().hset(STATE_KEY, key, JSON.stringify(next));
  await redis().publish(NOW_PLAYING_CHANNEL, JSON.stringify(await getNowPlaying()));
}

/** A stale "playing" (well past the track's end with no new event) reads as idle. */
function settle(p: NowPlayingPlayer, now: number): NowPlayingPlayer {
  if (p.state === 'playing' && p.track?.endsAt && now > p.track.endsAt + ENDED_GRACE_SECONDS) {
    return { ...p, state: 'idle' };
  }
  return p;
}

export async function getNowPlaying(): Promise<NowPlayingSnapshot> {
  const all = await redis().hgetall(STATE_KEY);
  const now = Date.now() / 1000;
  const players = Object.values(all)
    .map((raw) => {
      try {
        const { key: _key, ...player } = JSON.parse(raw) as Stored;
        return settle(player, now);
      } catch {
        return null;
      }
    })
    .filter((p): p is NowPlayingPlayer => p !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const current =
    players.find((p) => p.state === 'playing' && p.track) ??
    players.find((p) => p.track) ??
    null;
  return { isPlaying: current?.state === 'playing', current, players };
}
