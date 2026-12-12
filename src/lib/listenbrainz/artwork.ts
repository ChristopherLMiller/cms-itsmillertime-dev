/**
 * Album art for the now-playing widget from commercial catalogs (Deezer, then
 * iTunes), which match what was actually played far more reliably than
 * ListenBrainz's community MusicBrainz mapping. Neither API needs a key.
 *
 * Every candidate must match the scrobbled artist (and track or album), so a
 * fuzzy search hit for a different record is never shown.
 */

const LOOKUP_TIMEOUT_MS = 3000;

export type ArtworkQuery = {
  artist: string;
  track: string;
  album: string | null;
};

/**
 * Lowercase, accents stripped, edition/feature suffixes dropped, punctuation
 * collapsed: "Feel Something (Deluxe Edition) [Remastered]" → "feel something".
 */
export function normalizeTitle(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s*[([][^)\]]*[)\]]/g, ' ')
    .replace(/\s+-\s+(single|ep|remaster(ed)?|live|deluxe|bonus|explicit)\b.*$/, ' ')
    .replace(/\s+(feat\.?|ft\.?|featuring)\s+.*$/, ' ')
    .replace(/&/g, ' and ')
    .replace(/^the\s+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Same title, or one is the other plus extra words ("Artist" vs "Artist & Guest"). */
export function titlesMatch(a: string, b: string): boolean {
  const x = normalizeTitle(a);
  const y = normalizeTitle(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return `${x} `.startsWith(`${y} `) || `${y} `.startsWith(`${x} `);
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
  return res.json();
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

type DeezerAlbum = { title?: unknown; artist?: { name?: unknown }; cover_medium?: unknown };
type DeezerTrack = { title?: unknown; artist?: { name?: unknown }; album?: DeezerAlbum };

function deezerData<T>(body: unknown): T[] {
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as T[]) : [];
}

function quoted(value: string): string {
  return `"${value.replace(/"/g, '')}"`;
}

/** Deezer album search by artist + album name. */
async function deezerAlbum({ artist, album }: ArtworkQuery): Promise<string | null> {
  if (!album) return null;
  const q = `artist:${quoted(artist)} album:${quoted(album)}`;
  const body = await getJson(
    `https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=10`,
  );
  const hit = deezerData<DeezerAlbum>(body).find(
    (a) => titlesMatch(str(a.artist?.name), artist) && titlesMatch(str(a.title), album),
  );
  return str(hit?.cover_medium) || null;
}

/** Deezer track search by artist + track name; prefers the scrobbled album. */
async function deezerTrack({ artist, track, album }: ArtworkQuery): Promise<string | null> {
  const q = `artist:${quoted(artist)} track:${quoted(track)}`;
  const body = await getJson(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=15`);
  const hits = deezerData<DeezerTrack>(body).filter(
    (t) => titlesMatch(str(t.artist?.name), artist) && titlesMatch(str(t.title), track),
  );
  const best =
    (album ? hits.find((t) => titlesMatch(str(t.album?.title), album)) : undefined) ?? hits[0];
  return str(best?.album?.cover_medium) || null;
}

type ItunesSong = {
  artistName?: unknown;
  trackName?: unknown;
  collectionName?: unknown;
  artworkUrl100?: unknown;
};

/** iTunes song search; prefers the scrobbled album. */
async function itunesSong({ artist, track, album }: ArtworkQuery): Promise<string | null> {
  const params = new URLSearchParams({
    term: `${artist} ${track}`,
    media: 'music',
    entity: 'song',
    limit: '25',
  });
  const body = await getJson(`https://itunes.apple.com/search?${params}`);
  const results = (body as { results?: unknown } | null)?.results;
  const hits = (Array.isArray(results) ? (results as ItunesSong[]) : []).filter(
    (s) => titlesMatch(str(s.artistName), artist) && titlesMatch(str(s.trackName), track),
  );
  const best =
    (album ? hits.find((s) => titlesMatch(str(s.collectionName), album)) : undefined) ?? hits[0];
  const art = str(best?.artworkUrl100);
  // The 100px thumb URL takes any size; 300px stays sharp at 3x on the 56px card.
  return art ? art.replace(/\/\d+x\d+bb\./, '/300x300bb.') : null;
}

async function attempt(
  name: string,
  lookup: (q: ArtworkQuery) => Promise<string | null>,
  q: ArtworkQuery,
): Promise<string | null> {
  try {
    return await lookup(q);
  } catch (error) {
    console.warn(`ListenBrainz artwork: ${name} lookup failed:`, error);
    return null;
  }
}

/**
 * Best album art for a track, or null: a Deezer match on the scrobbled album
 * first, then the iTunes song (on that album when listed), then the Deezer song.
 */
export async function findArtwork(q: ArtworkQuery): Promise<string | null> {
  if (!q.artist.trim() || !q.track.trim()) return null;
  const [album, itunes] = await Promise.all([
    attempt('Deezer album', deezerAlbum, q),
    attempt('iTunes', itunesSong, q),
  ]);
  return album ?? itunes ?? (await attempt('Deezer track', deezerTrack, q));
}

type ItunesAlbum = { artistName?: unknown; collectionName?: unknown; artworkUrl100?: unknown };

/** iTunes album search by artist + album name. */
async function itunesAlbum({ artist, album }: ArtworkQuery): Promise<string | null> {
  if (!album) return null;
  const params = new URLSearchParams({
    term: `${artist} ${album}`,
    media: 'music',
    entity: 'album',
    limit: '25',
  });
  const body = await getJson(`https://itunes.apple.com/search?${params}`);
  const results = (body as { results?: unknown } | null)?.results;
  const hit = (Array.isArray(results) ? (results as ItunesAlbum[]) : []).find(
    (a) => titlesMatch(str(a.artistName), artist) && titlesMatch(str(a.collectionName), album),
  );
  const art = str(hit?.artworkUrl100);
  return art ? art.replace(/\/\d+x\d+bb\./, '/300x300bb.') : null;
}

/** Cover for an album (no track): Deezer, then iTunes. */
export async function findAlbumArtwork(artist: string, album: string): Promise<string | null> {
  if (!artist.trim() || !album.trim()) return null;
  const q: ArtworkQuery = { artist, album, track: '' };
  return (
    (await attempt('Deezer album', deezerAlbum, q)) ??
    (await attempt('iTunes album', itunesAlbum, q))
  );
}

type DeezerArtist = { name?: unknown; picture_medium?: unknown };

/** Deezer's photo of an artist (an exact name match only), or null. */
export async function findArtistImage(artist: string): Promise<string | null> {
  if (!artist.trim()) return null;
  const q: ArtworkQuery = { artist, album: null, track: '' };
  return attempt(
    'Deezer artist',
    async () => {
      const body = await getJson(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(artist)}&limit=10`,
      );
      const hit = deezerData<DeezerArtist>(body).find(
        (a) => normalizeTitle(str(a.name)) === normalizeTitle(artist),
      );
      const image = str(hit?.picture_medium);
      // Deezer's placeholder for artists with no photo has an empty hash in its path.
      return image && !image.includes('/artist//') ? image : null;
    },
    q,
  );
}
