import { getTrustedOrigins } from '@/lib/auth/trustedOrigins';
import { headersWithCors, type PayloadRequest } from 'payload';

/**
 * Payload's CORS headers, with Allow-Origin upgraded for trusted /
 * *.itsmillertime.dev preview origins (same rule as the ListenBrainz endpoints).
 */
export function corsHeaders(req: PayloadRequest, extra?: Record<string, string>): Headers {
  const headers = headersWithCors({ headers: new Headers(extra), req });
  const origin = req.headers.get('origin');
  if (origin) {
    const n = origin.replace(/\/$/, '');
    const allowed = getTrustedOrigins(req as unknown as Request);
    if (allowed.some((a) => a.replace(/\/$/, '') === n)) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Vary', 'Origin');
    }
  }
  return headers;
}
