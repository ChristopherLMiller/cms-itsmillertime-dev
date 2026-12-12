export type NowPlayingTrack = {
  name: string;
  artist: string;
  album: string | null;
  url: string;
  image: string | null;
};

export type NowPlayingResponse = {
  isPlaying: boolean;
  track: NowPlayingTrack | null;
};

type MbidMapping = {
  recording_mbid?: string;
  release_mbid?: string;
  caa_id?: number;
  caa_release_mbid?: string;
};

type AdditionalInfo = {
  recording_mbid?: string;
  release_mbid?: string;
  origin_url?: string;
};

export type ListenRaw = {
  track_metadata?: {
    track_name?: string;
    artist_name?: string;
    release_name?: string;
    additional_info?: AdditionalInfo;
    mbid_mapping?: MbidMapping;
  };
};

/** Release MBID + Cover Art Archive image id, enough to build a direct cover URL. */
export type CoverArtRef = { releaseMbid: string; caaId?: number };

const MBID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mbid(value: unknown): string | null {
  return typeof value === 'string' && MBID_RE.test(value.trim())
    ? value.trim().toLowerCase()
    : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Returns the first listen from a ListenBrainz `playing-now` or `listens` response. */
export function firstListen(body: unknown): ListenRaw | null {
  if (!body || typeof body !== 'object') return null;
  const listens = (body as { payload?: { listens?: unknown } }).payload?.listens;
  if (!Array.isArray(listens) || !listens.length) return null;
  const first = listens[0];
  return first && typeof first === 'object' ? (first as ListenRaw) : null;
}

export function coverArtUrl(ref: CoverArtRef): string {
  return ref.caaId
    ? `https://coverartarchive.org/release/${ref.releaseMbid}/${ref.caaId}-250.jpg`
    : `https://coverartarchive.org/release/${ref.releaseMbid}/front-250`;
}

/**
 * Cover art from the listen itself. Prefers ListenBrainz's own mapping (it
 * carries a known CAA image id); falls back to the release MBID the scrobbler
 * submitted, which may have no art (the widget hides a broken image).
 */
export function coverArtFromListen(listen: ListenRaw): CoverArtRef | null {
  const meta = listen.track_metadata;
  const mapping = meta?.mbid_mapping;
  const caaRelease = mbid(mapping?.caa_release_mbid);
  if (caaRelease && typeof mapping?.caa_id === 'number') {
    return { releaseMbid: caaRelease, caaId: mapping.caa_id };
  }
  const release = mbid(meta?.additional_info?.release_mbid) ?? mbid(mapping?.release_mbid);
  return release ? { releaseMbid: release } : null;
}

/** MusicBrainz recording search for a listen with no recording MBID. */
export function musicbrainzSearchUrl(artist: string, track: string): string {
  const quote = (v: string) => `"${v.replace(/["\\]/g, '')}"`;
  const query = artist
    ? `recording:${quote(track)} AND artist:${quote(artist)}`
    : `recording:${quote(track)}`;
  return `https://musicbrainz.org/search?${new URLSearchParams({ query, type: 'recording', method: 'advanced' })}`;
}

/**
 * Normalizes a listen into the widget's track shape. The link is the track's
 * MusicBrainz recording, or a MusicBrainz search when the listen has none.
 */
export function normalizeListen(listen: ListenRaw, image: string | null): NowPlayingTrack | null {
  const meta = listen.track_metadata;
  const name = text(meta?.track_name);
  if (!name) return null;
  const artist = text(meta?.artist_name);

  const recording =
    mbid(meta?.mbid_mapping?.recording_mbid) ?? mbid(meta?.additional_info?.recording_mbid);

  return {
    name,
    artist,
    album: text(meta?.release_name) || null,
    url: recording
      ? `https://musicbrainz.org/recording/${recording}`
      : musicbrainzSearchUrl(artist, name),
    image,
  };
}
