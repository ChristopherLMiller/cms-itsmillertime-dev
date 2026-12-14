import {
  alreadySeen,
  markSeen,
  STATE_EVENTS,
  updateNowPlaying,
} from '@/lib/music-assistant/state';
import { isMaEvent, SUPPORTED_VERSION, type MaEvent } from '@/lib/music-assistant/types';
import { verifySignature, webhookSecret } from '@/lib/music-assistant/verify';
import type { PayloadRequest } from 'payload';

/**
 * Receiver for the Music Assistant "Webhook events" plugin.
 *   POST /api/music-assistant/webhook
 *
 * Requests must be signed with MUSIC_ASSISTANT_WEBHOOK_SECRET (the agent's
 * signing secret). The plugin retries 408 / 429 / 5xx and drops other 4xx, so
 * only failures worth retrying (Redis / R2 errors) answer 5xx.
 *
 * Playback events update the live now-playing state (lib/music-assistant/state),
 * which SSE clients of GET /api/music-assistant/now-playing/stream receive.
 * Unknown events are acknowledged and ignored. Events are deduplicated on id.
 */

/** The plugin's largest payload is a track with a ~60 KB data URL. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;

type Handler = (event: MaEvent) => Promise<void>;

function handlerFor(name: string): Handler | null {
  if (STATE_EVENTS.has(name)) return updateNowPlaying;
  if (name === 'test') {
    return async (event) => {
      console.info(`Music Assistant: test event from agent "${event.agent}" (${event.server_id})`);
    };
  }
  return null;
}

export async function musicAssistantWebhookHandler(req: PayloadRequest): Promise<Response> {
  const secret = webhookSecret();
  if (!secret) {
    console.error('Music Assistant: MUSIC_ASSISTANT_WEBHOOK_SECRET is not set; refusing webhook');
    return Response.json({ error: 'Receiver not configured' }, { status: 503 });
  }
  if (!req.arrayBuffer) {
    return Response.json({ error: 'Missing body' }, { status: 400 });
  }

  const declaredLength = Number(req.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return Response.json({ error: 'Body too large' }, { status: 413 });
  }

  // Verify against the raw bytes before parsing: re-serialising changes them.
  const raw = Buffer.from(await req.arrayBuffer.call(req));
  if (raw.length > MAX_BODY_BYTES) {
    return Response.json({ error: 'Body too large' }, { status: 413 });
  }
  if (
    !verifySignature(
      secret,
      req.headers.get('x-ma-timestamp'),
      req.headers.get('x-ma-signature'),
      raw,
    )
  ) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw.toString('utf8'));
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (!isMaEvent(body)) {
    return Response.json({ error: 'Not a Music Assistant event' }, { status: 400 });
  }
  if (body.version !== SUPPORTED_VERSION) {
    console.warn(`Music Assistant: ignoring payload version ${body.version} (${body.event})`);
    return new Response(null, { status: 204 });
  }

  const handler = handlerFor(body.event);
  if (!handler) return new Response(null, { status: 204 });

  try {
    // Deduplicate on id (at-least-once delivery); marked only once handled, so failures retry.
    if (await alreadySeen(body.id)) return new Response(null, { status: 204 });
    await handler(body);
    await markSeen(body.id);
  } catch (error) {
    console.error(`Music Assistant: ${body.event} (${body.id}) failed:`, error);
    // 5xx so the plugin retries; handlers are idempotent.
    return Response.json({ error: 'Processing failed' }, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
