import { hasAnyRole } from '@delmaredigital/payload-better-auth';
import type { PayloadRequest } from 'payload';

/** Admins and MCP API keys (issued by admins) may read content that isn't public. */
export function isTrustedReader(req: PayloadRequest): boolean {
  if (!req.user) return false;
  if (req.user.collection === 'payload-mcp-api-keys') return true;
  return hasAnyRole(req.user, ['admin']);
}
