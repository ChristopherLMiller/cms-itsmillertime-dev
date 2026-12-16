import type { PayloadRequest, Where } from 'payload';
import { isTrustedReader } from '../isTrustedReader';

/** Limit the users collection to the signed-in user's own record. Pair with `authenticated()`. */
export const selfFilter = async ({ req }: { req: PayloadRequest }): Promise<Where> => {
  if (isTrustedReader(req)) return {};
  // Other auth collections have their own ids, which can equal a user's id.
  if (req.user?.collection !== 'users') throw new Error('selfFilter needs a signed-in user');
  return { id: { equals: req.user.id } };
};
