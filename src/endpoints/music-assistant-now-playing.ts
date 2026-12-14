import { corsHeaders } from '@/lib/music-assistant/cors';
import { onNowPlayingUpdate } from '@/lib/music-assistant/redis';
import { getNowPlaying } from '@/lib/music-assistant/state';
import type { PayloadRequest } from 'payload';

/**
 * Live now-playing from Music Assistant (kept by the webhook receiver).
 *
 *   GET /api/music-assistant/now-playing          JSON snapshot
 *   GET /api/music-assistant/now-playing/stream   Server-Sent Events
 *
 * The stream sends a `now-playing` event with the full snapshot on connect and
 * after every change, and a comment every 25 s so proxies keep it open.
 * Browsers: `new EventSource(url)`, which reconnects by itself.
 */

const HEARTBEAT_MS = 25 * 1000;

export async function musicAssistantNowPlayingHandler(req: PayloadRequest): Promise<Response> {
  try {
    const snapshot = await getNowPlaying();
    return Response.json(snapshot, {
      headers: corsHeaders(req, { 'Cache-Control': 'no-store' }),
    });
  } catch (error) {
    console.error('Music Assistant: now-playing read failed:', error);
    return Response.json(
      { error: 'Now playing unavailable' },
      { status: 503, headers: corsHeaders(req) },
    );
  }
}

export async function musicAssistantNowPlayingStreamHandler(
  req: PayloadRequest,
): Promise<Response> {
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const sendSnapshot = (json: string) => send(`event: now-playing\ndata: ${json}\n\n`);

      // Subscribe before reading the snapshot so no change falls in between.
      const unsubscribe = onNowPlayingUpdate(sendSnapshot);
      const heartbeat = setInterval(() => send(': ping\n\n'), HEARTBEAT_MS);
      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };
      req.signal?.addEventListener('abort', () => cleanup());

      send('retry: 5000\n\n');
      try {
        sendSnapshot(JSON.stringify(await getNowPlaying()));
      } catch (error) {
        console.error('Music Assistant: now-playing read failed:', error);
        send(`event: error\ndata: {"error":"Now playing unavailable"}\n\n`);
      }
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: corsHeaders(req, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Next's gzip and nginx-style proxies would otherwise buffer the stream.
      'Content-Encoding': 'none',
      'X-Accel-Buffering': 'no',
    }),
  });
}
