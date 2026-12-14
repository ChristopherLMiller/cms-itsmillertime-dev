/**
 * Payload format version 1 of the Music Assistant "Webhook events" plugin.
 * Spec: https://github.com/ChristopherLMiller/ma-webhook-events/blob/main/WEBHOOK_EVENTS.md
 *
 * Every field is treated as untrusted: later plugin versions may add fields
 * without changing `version`, and most fields are nullable.
 */

export const SUPPORTED_VERSION = 1;

export type MaPlayer = { id: string; name: string };

export type MaUser = { id: string; username: string | null; display_name: string | null };

export type MaTrack = {
  queue_item_id: string;
  uri: string;
  media_type: string;
  name: string;
  version: string | null;
  artist: string | null;
  artists: string[];
  album: string | null;
  provider: string | null;
  duration: number | null;
  image_url: string | null;
  /** `data:image/jpeg;base64,...` (≤ 300×300) when the art is only reachable on the MA network. */
  image_data: string | null;
  state: 'playing' | 'paused' | 'idle' | 'unknown';
  position: number;
  started_at: number;
  ends_at: number | null;
  added_by_autoplay: boolean;
  stream?: {
    title: string | null;
    artist: string | null;
    album: string | null;
    station: string | null;
  };
};

export type MaEventName =
  | 'track_changed'
  | 'playback_state_changed'
  | 'seek'
  | 'queue_ended'
  | 'track_played'
  | 'volume_changed'
  | 'power_changed'
  | 'favorite_updated'
  | 'test';

export type MaEvent = {
  version: number;
  id: string;
  /** A known event name, or one added by a later plugin version. */
  event: MaEventName | (string & {});
  timestamp: number;
  server_id: string;
  agent: string;
  player: MaPlayer | null;
  user: MaUser | null;
  track: MaTrack | null;
  data: Record<string, unknown>;
};

/** Narrow a parsed body to the envelope; inner fields are still checked where used. */
export function isMaEvent(body: unknown): body is MaEvent {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const b = body as Record<string, unknown>;
  return (
    typeof b.version === 'number' &&
    typeof b.id === 'string' &&
    typeof b.event === 'string' &&
    typeof b.server_id === 'string' &&
    (b.track === null || b.track === undefined || typeof b.track === 'object')
  );
}
