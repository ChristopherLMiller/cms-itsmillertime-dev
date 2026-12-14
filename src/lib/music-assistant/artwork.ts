import { createHash } from 'node:crypto';
import type { MaTrack } from '@/lib/music-assistant/types';
import { MUSIC_CACHE_PREFIX, objectExists, putObject } from '@/lib/music-assistant/storage';

/**
 * Embedded artwork from Music Assistant (`track.image_data`), which only the MA
 * server can otherwise serve (local files). It is stored once in R2 under
 * `music-cache/artwork/<sha256>.<ext>` and served by
 * GET /api/music-assistant/artwork/:file, for the now-playing state.
 */

const ARTWORK_FOLDER = `${MUSIC_CACHE_PREFIX}/artwork`;
/** The plugin sends at most 300×300 (15 to 60 KB); anything far bigger is not what we expect. */
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;
type ImageType = keyof typeof TYPES;

export const ARTWORK_FILE_RE = /^[0-9a-f]{64}\.(jpg|png|webp)$/;

export const CONTENT_TYPE_BY_EXT: Record<string, ImageType> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** Media types whose artwork belongs to the song (a radio's is the station logo). */
const ARTWORK_MEDIA_TYPES = new Set(['track', 'podcast_episode', 'audiobook']);

export function artworkObjectKey(file: string): string {
  return `${ARTWORK_FOLDER}/${file}`;
}

export function artworkPublicUrl(file: string): string {
  const base = (process.env.NEXT_PUBLIC_SERVER_URL || 'https://cms.itsmillertime.dev').replace(
    /\/$/,
    '',
  );
  return `${base}/api/music-assistant/artwork/${file}`;
}

/** Checks the magic bytes, so a mislabelled data URL is never served as an image. */
function sniff(bytes: Buffer): ImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/** Decodes a base64 `data:image/...` URL. Null when it is not a supported image. */
export function decodeImageDataUrl(dataUrl: string): { bytes: Buffer; type: ImageType } | null {
  const match = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return null;
  const type = sniff(bytes);
  return type ? { bytes, type } : null;
}

function artworkFileName(bytes: Buffer, type: ImageType): string {
  return `${createHash('sha256').update(bytes).digest('hex')}.${TYPES[type]}`;
}

/**
 * Stores a track's embedded artwork, if it has any. Idempotent: the file name
 * is the content hash. `currentUrl` is the artwork already shown for this
 * player; when the bytes match it, storage is not touched. Returns the public URL.
 */
export async function storeTrackArtwork(
  track: MaTrack,
  currentUrl: string | null = null,
): Promise<string | null> {
  if (typeof track.image_data !== 'string' || !track.image_data) return null;
  if (!ARTWORK_MEDIA_TYPES.has(track.media_type)) return null;

  const decoded = decodeImageDataUrl(track.image_data);
  if (!decoded) {
    console.warn('Music Assistant: ignoring image_data that is not a supported image');
    return null;
  }
  const file = artworkFileName(decoded.bytes, decoded.type);
  const url = artworkPublicUrl(file);
  if (url === currentUrl) return url;
  const key = artworkObjectKey(file);
  if (!(await objectExists(key))) await putObject(key, decoded.bytes, decoded.type);
  return url;
}

/**
 * Artwork a browser anywhere can load: stored embedded art first, else
 * `image_url` unless it points at the MA server's LAN-only image proxy.
 */
export function publicImageUrl(track: MaTrack, storedUrl: string | null): string | null {
  if (storedUrl) return storedUrl;
  const url = typeof track.image_url === 'string' ? track.image_url : '';
  if (!/^https:\/\//i.test(url) || url.includes('/imageproxy/')) return null;
  return url;
}
