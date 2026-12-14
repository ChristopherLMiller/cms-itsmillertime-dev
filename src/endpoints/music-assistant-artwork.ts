import {
  ARTWORK_FILE_RE,
  artworkObjectKey,
  CONTENT_TYPE_BY_EXT,
} from '@/lib/music-assistant/artwork';
import { getObject } from '@/lib/music-assistant/storage';
import type { PayloadRequest } from 'payload';

/**
 * Public artwork stored from Music Assistant webhooks.
 *   GET /api/music-assistant/artwork/:file   (file = <sha256>.<jpg|png|webp>)
 *
 * Names are content hashes, so responses are cacheable forever (Cloudflare
 * keeps them at the edge after the first request).
 */
export async function musicAssistantArtworkHandler(req: PayloadRequest): Promise<Response> {
  const file = String(req.routeParams?.file ?? '');
  if (!ARTWORK_FILE_RE.test(file)) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  try {
    const obj = await getObject(artworkObjectKey(file));
    if (!obj) return Response.json({ error: 'Not found' }, { status: 404 });
    const ext = file.slice(file.lastIndexOf('.') + 1);
    return new Response(Buffer.from(obj.body), {
      status: 200,
      headers: {
        'Content-Type': CONTENT_TYPE_BY_EXT[ext] ?? 'application/octet-stream',
        'Content-Length': String(obj.body.byteLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error(`Music Assistant: artwork read failed (${file}):`, error);
    return Response.json({ error: 'Storage error' }, { status: 502 });
  }
}
