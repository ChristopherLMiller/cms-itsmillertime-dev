import type { PayloadRequest } from 'payload';

export function authenticated() {
  return async ({ req }: { req: PayloadRequest }) => Boolean(req.user);
}
