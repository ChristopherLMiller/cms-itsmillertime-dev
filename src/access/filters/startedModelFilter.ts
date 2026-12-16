import type { PayloadRequest, Where } from 'payload';
import { isTrustedReader } from '../isTrustedReader';

/** Hide models that haven't been started. */
export const startedModelFilter = async ({ req }: { req: PayloadRequest }): Promise<Where> => {
  if (isTrustedReader(req)) return {};
  return { 'model_meta.status': { not_equals: 'NOT_STARTED' } };
};
