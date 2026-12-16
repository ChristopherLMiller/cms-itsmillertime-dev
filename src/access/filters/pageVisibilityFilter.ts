import type { PayloadRequest, Where } from 'payload';
import { isTrustedReader } from '../isTrustedReader';

/** Enforce a page's `visibility` setting. Pages saved before the field existed count as ALL. */
export const pageVisibilityFilter = async ({ req }: { req: PayloadRequest }): Promise<Where> => {
  if (isTrustedReader(req)) return {};

  const everyone: Where[] = [
    { visibility: { equals: 'ALL' } },
    { visibility: { exists: false } },
  ];
  if (!req.user) return { or: [...everyone, { visibility: { equals: 'ANONYMOUS' } }] };

  const roles =
    req.user.collection === 'users' && Array.isArray(req.user.role) ? req.user.role : [];
  return {
    or: [
      ...everyone,
      { visibility: { equals: 'AUTHENTICATED' } },
      ...(roles.length > 0
        ? [
            {
              and: [{ visibility: { equals: 'PRIVILEGED' } }, { permittedRoles: { in: roles } }],
            },
          ]
        : []),
    ],
  };
};
