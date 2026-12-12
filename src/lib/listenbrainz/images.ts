import { cachedImage, getJson } from '@/lib/listenbrainz/api';
import {
  findAlbumArtwork,
  findArtistImage,
  findArtwork,
  normalizeTitle,
} from '@/lib/listenbrainz/artwork';
import {
  coverArtFromListen,
  coverArtUrl,
  type CoverArtRef,
  type ListenRaw,
} from '@/lib/listenbrainz/parseListens';
import type { PayloadRequest } from 'payload';

/**
 * Cached images for listens, albums and artists. Deezer / iTunes come first
 * (see artwork.ts); Cover Art Archive via ListenBrainz's MusicBrainz mapping
 * is the fallback.
 */

const PREFIX = 'payload:listenbrainz:v1:art:';

function key(...parts: string[]): string {
  return `${PREFIX}${parts.map(normalizeTitle).join('|')}`;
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
    console.warn('ListenBrainz: cover art lookup failed:', error);
    return null;
  }
}

/** Album art for a listen, cached per artist / album / track. */
export function listenImage(
  req: PayloadRequest,
  listen: ListenRaw,
  token: string,
): Promise<string | null> {
  const meta = listen.track_metadata;
  const artist = meta?.artist_name?.trim() ?? '';
  const track = meta?.track_name?.trim() ?? '';
  const album = meta?.release_name?.trim() || null;
  return cachedImage(req, key(artist, album ?? '', track), async () => {
    const found = await findArtwork({ artist, track, album });
    if (found) return found;
    const art = coverArtFromListen(listen) ?? (await lookupCoverArt(listen, token));
    return art ? coverArtUrl(art) : null;
  });
}

/** Art for a track from the stats, cached with the same key as its listens. */
export function trackImage(
  req: PayloadRequest,
  {
    artist,
    name,
    album,
    caaImage,
  }: { artist: string; name: string; album: string | null; caaImage: string | null },
): Promise<string | null> {
  return cachedImage(req, key(artist, album ?? '', name), async () => {
    return (await findArtwork({ artist, track: name, album })) ?? caaImage;
  });
}

/** Album cover, cached per artist / album. */
export function albumImage(
  req: PayloadRequest,
  { artist, name, caaImage }: { artist: string; name: string; caaImage: string | null },
): Promise<string | null> {
  return cachedImage(req, `${key(artist, name)}|album`, async () => {
    return (await findAlbumArtwork(artist, name)) ?? caaImage;
  });
}

/** Artist photo from Deezer, cached per artist. */
export function artistImage(req: PayloadRequest, artist: string): Promise<string | null> {
  return cachedImage(req, `${key(artist)}|artist`, () => findArtistImage(artist));
}
