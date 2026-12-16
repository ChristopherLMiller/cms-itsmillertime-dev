import type { PayloadRequest, Where } from 'payload';
import { isTrustedReader } from '../isTrustedReader';

/**
 * Published documents only. Payload applies this to versions as well, so
 * `?draft=true` can't return unpublished edits of a published document.
 */
export const publishedFilter = async ({ req }: { req: PayloadRequest }): Promise<Where> => {
  if (isTrustedReader(req)) return {};
  return { _status: { equals: 'published' } };
};
