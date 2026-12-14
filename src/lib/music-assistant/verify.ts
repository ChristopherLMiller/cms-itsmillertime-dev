import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signature check for Music Assistant webhooks (spec section 2.2):
 * `X-MA-Signature: sha256=<hex HMAC-SHA256(secret, "<X-MA-Timestamp>." + raw body)>`.
 */

/** Retries keep the original timestamp and can arrive about a minute late. */
const MAX_AGE_SECONDS = 300;

export function webhookSecret(): string {
  return process.env.MUSIC_ASSISTANT_WEBHOOK_SECRET?.trim() ?? '';
}

export function verifySignature(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  rawBody: Buffer,
  nowSeconds = Date.now() / 1000,
): boolean {
  if (!timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > MAX_AGE_SECONDS) return false;

  const expected = Buffer.from(
    'sha256=' +
      createHmac('sha256', secret)
        .update(Buffer.concat([Buffer.from(`${timestamp}.`), rawBody]))
        .digest('hex'),
  );
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
