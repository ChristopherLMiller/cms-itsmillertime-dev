import type { OpenApiExtension } from '@seshuk/payload-plugin-openapi';

/**
 * OpenAPI Operation Objects attached via `custom.openapi` on Payload endpoints,
 * plus an extension for App Router routes the sidebar plugin requires.
 */

const errorSchema = {
  type: 'object' as const,
  properties: {
    error: { type: 'string' as const },
  },
  required: ['error'] as const,
};

const adminSecurity = [{ PayloadToken: [] }];

export const openapiHealth = {
  summary: 'Health check',
  description: 'Returns service health and database connectivity.',
  tags: ['System'],
  responses: {
    '200': {
      description: 'Service is healthy',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              healthStatus: { type: 'string', example: 'healthy' },
              timestamp: { type: 'string', format: 'date-time' },
              uptime: { type: 'number' },
              database: { type: 'string', example: 'connected' },
            },
          },
        },
      },
    },
    '500': {
      description: 'Service is unhealthy',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
};

export const openapiContactForm = {
  summary: 'Submit contact form',
  description:
    'Queues a contact-form email job. Requires `CONTACT_EMAIL` and Resend configuration.',
  tags: ['Public'],
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['name', 'email', 'message'],
          properties: {
            name: { type: 'string' },
            email: { type: 'string', format: 'email' },
            message: { type: 'string' },
          },
        },
      },
    },
  },
  responses: {
    '200': {
      description: 'Message queued',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: { success: { type: 'boolean', example: true } },
          },
        },
      },
    },
    '400': {
      description: 'Validation error',
      content: { 'application/json': { schema: errorSchema } },
    },
    '500': {
      description: 'Queue or configuration failure',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
};

export const openapiGalleryProductRequest = {
  summary: 'Request a gallery image shop listing',
  description:
    'Creates a waitlist request for a gallery image that is not yet listed in the shop, and emails support. Duplicate pending requests for the same email + image are ignored.',
  tags: ['Public'],
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['name', 'email', 'galleryImageId'],
          properties: {
            name: { type: 'string' },
            email: { type: 'string', format: 'email' },
            galleryImageId: { type: 'integer', minimum: 1 },
            albumSlug: { type: 'string' },
          },
        },
      },
    },
  },
  responses: {
    '200': {
      description: 'Request saved (or already pending)',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              duplicate: { type: 'boolean' },
            },
          },
        },
      },
    },
    '400': {
      description: 'Validation error',
      content: { 'application/json': { schema: errorSchema } },
    },
    '404': {
      description: 'Gallery image not found',
      content: { 'application/json': { schema: errorSchema } },
    },
    '500': {
      description: 'Save or queue failure',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
};

export const openapiGalleryImageTracking = {
  summary: 'Track gallery image event',
  description: 'Increments a tracking counter on a gallery image (view, download, like, etc.).',
  tags: ['Public'],
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['id', 'event'],
          properties: {
            id: { type: 'integer', minimum: 1 },
            event: {
              type: 'string',
              enum: ['view', 'download', 'like', 'dislike', 'share'],
            },
          },
        },
      },
    },
  },
  responses: {
    '200': {
      description: 'Updated tracking counts',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              tracking: {
                type: 'object',
                properties: {
                  views: { type: 'integer' },
                  downloads: { type: 'integer' },
                  likes: { type: 'integer' },
                  dislikes: { type: 'integer' },
                  comments: { type: 'integer' },
                  shares: { type: 'integer' },
                },
              },
            },
          },
        },
      },
    },
    '400': {
      description: 'Invalid id or event',
      content: { 'application/json': { schema: errorSchema } },
    },
    '404': {
      description: 'Gallery image not found',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
};

export const openapiMedusaProductStatusGet = {
  summary: 'Get Medusa product status for a gallery image',
  description: 'Admin-only. Looks up the linked Medusa product for a gallery image.',
  tags: ['Medusa'],
  security: adminSecurity,
  parameters: [
    {
      name: 'galleryImageId',
      in: 'query',
      required: true,
      schema: { type: 'integer', minimum: 1 },
    },
  ],
  responses: {
    '200': { description: 'Product status payload' },
    '401': { description: 'Unauthorized' },
    '404': { description: 'Image or product not found' },
  },
};

export const openapiMedusaProductStatusPost = {
  summary: 'Set Medusa product publish status',
  description: 'Admin-only. Sets draft/published status on the linked Medusa product.',
  tags: ['Medusa'],
  security: adminSecurity,
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['galleryImageId', 'status'],
          properties: {
            galleryImageId: { type: 'integer', minimum: 1 },
            status: { type: 'string', enum: ['draft', 'published'] },
          },
        },
      },
    },
  },
  responses: {
    '200': { description: 'Status updated' },
    '400': { description: 'Validation error' },
    '401': { description: 'Unauthorized' },
  },
};

export const openapiMedusaProductCreate = {
  summary: 'Create Medusa product from gallery image',
  description: 'Admin-only. Creates a Medusa product and stores `medusaProductId` on the image.',
  tags: ['Medusa'],
  security: adminSecurity,
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['galleryImageId', 'title'],
          properties: {
            galleryImageId: { type: 'integer', minimum: 1 },
            title: { type: 'string' },
            description: { type: 'string' },
            sku: { type: 'string' },
            sellsDigital: { type: 'boolean' },
            digitalPriceUSD: { type: 'number' },
            offeringSetIds: { type: 'array', items: { type: 'string' } },
            imageSource: { type: 'string', enum: ['gallery', 'upload', 'keep'] },
            collectionId: { type: 'string', nullable: true },
            salesChannelId: { type: 'string', nullable: true },
            shippingProfileId: { type: 'string' },
          },
        },
      },
    },
  },
  responses: {
    '200': { description: 'Product created' },
    '400': { description: 'Validation error' },
    '401': { description: 'Unauthorized' },
    '409': { description: 'Image already listed' },
  },
};

export const openapiMedusaProductUpdate = {
  summary: 'Update Medusa product for a gallery image',
  description: 'Admin-only. Updates the linked Medusa product.',
  tags: ['Medusa'],
  security: adminSecurity,
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['galleryImageId', 'title'],
          properties: {
            galleryImageId: { type: 'integer', minimum: 1 },
            title: { type: 'string' },
            description: { type: 'string' },
            sku: { type: 'string' },
            sellsDigital: { type: 'boolean' },
            digitalPriceUSD: { type: 'number' },
            offeringSetIds: { type: 'array', items: { type: 'string' } },
            imageSource: { type: 'string', enum: ['gallery', 'upload', 'keep'] },
            collectionId: { type: 'string', nullable: true },
            salesChannelId: { type: 'string', nullable: true },
            shippingProfileId: { type: 'string' },
          },
        },
      },
    },
  },
  responses: {
    '200': { description: 'Product updated' },
    '400': { description: 'Validation error' },
    '401': { description: 'Unauthorized' },
    '409': { description: 'Image is not listed yet' },
  },
};

export const openapiMedusaProductNotifyWaitlist = {
  summary: 'Email pending purchase-request waitlist',
  description:
    'Admin-only. Queues “now available” emails for pending product requests on this gallery image. Safe to retry; already-notified rows are skipped.',
  tags: ['Medusa'],
  security: adminSecurity,
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['galleryImageId'],
          properties: {
            galleryImageId: { type: 'integer', minimum: 1 },
          },
        },
      },
    },
  },
  responses: {
    '200': { description: 'Waitlist emails queued' },
    '401': { description: 'Unauthorized' },
    '409': { description: 'Image is not listed yet' },
  },
};

export const openapiMedusaProductDelete = {
  summary: 'Delete Medusa product for a gallery image',
  description: 'Admin-only. Deletes the Medusa product and clears the Payload pointer.',
  tags: ['Medusa'],
  security: adminSecurity,
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['galleryImageId'],
          properties: {
            galleryImageId: { type: 'integer', minimum: 1 },
          },
        },
      },
    },
  },
  responses: {
    '200': { description: 'Product deleted' },
    '401': { description: 'Unauthorized' },
  },
};

export const openapiMedusaCollectionsGet = {
  summary: 'List Medusa collections',
  tags: ['Medusa'],
  security: adminSecurity,
  responses: {
    '200': { description: 'Collections list' },
    '401': { description: 'Unauthorized' },
  },
};

export const openapiMedusaCollectionsPost = {
  summary: 'Create Medusa collection',
  tags: ['Medusa'],
  security: adminSecurity,
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['title'],
          properties: {
            title: { type: 'string' },
          },
        },
      },
    },
  },
  responses: {
    '200': { description: 'Collection created' },
    '400': { description: 'Validation error' },
    '401': { description: 'Unauthorized' },
  },
};

export const openapiMedusaSalesChannels = {
  summary: 'List Medusa sales channels',
  tags: ['Medusa'],
  security: adminSecurity,
  responses: {
    '200': { description: 'Sales channels list' },
    '401': { description: 'Unauthorized' },
  },
};

export const openapiMedusaOfferingSets = {
  summary: 'List Medusa offering sets',
  tags: ['Medusa'],
  security: adminSecurity,
  responses: {
    '200': { description: 'Offering sets list' },
    '401': { description: 'Unauthorized' },
  },
};

export const openapiMedusaShippingProfiles = {
  summary: 'List Medusa shipping profiles',
  tags: ['Medusa'],
  security: adminSecurity,
  responses: {
    '200': { description: 'Shipping profiles list' },
    '401': { description: 'Unauthorized' },
  },
};

const modelIdBody = {
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['modelId'],
        properties: { modelId: { type: 'integer' } },
      },
    },
  },
};

export const openapiModelTimeStatus = {
  summary: 'Get the running model timer',
  description:
    "Admin-only. Returns the running time entry (if any). With `modelId`, also returns that model's total and status.",
  tags: ['Time Tracking'],
  security: adminSecurity,
  parameters: [{ name: 'modelId', in: 'query', required: false, schema: { type: 'integer' } }],
  responses: {
    '200': { description: 'Timer status' },
    '400': { description: 'Invalid modelId' },
    '401': { description: 'Unauthorized' },
    '404': { description: 'Model not found' },
  },
};

export const openapiModelTimeStart = {
  summary: 'Start a model timer',
  description:
    'Admin-only. Stops any running timer, then starts one on the model. A NOT_STARTED model is moved to IN_PROGRESS; COMPLETED models are rejected.',
  tags: ['Time Tracking'],
  security: adminSecurity,
  requestBody: modelIdBody,
  responses: {
    '200': { description: 'Timer started (or already running on this model)' },
    '400': { description: 'Invalid modelId' },
    '401': { description: 'Unauthorized' },
    '404': { description: 'Model not found' },
    '409': { description: 'Model is completed, or another timer was started concurrently' },
  },
};

export const openapiModelTimeStop = {
  summary: 'Stop the running model timer',
  description: 'Admin-only. Stops the running time entry.',
  tags: ['Time Tracking'],
  security: adminSecurity,
  responses: {
    '200': { description: 'Timer stopped' },
    '401': { description: 'Unauthorized' },
    '409': { description: 'No timer is running' },
  },
};

export const openapiBggCollection = {
  summary: 'BoardGameGeek collection proxy',
  description: 'Public. Fetches a BGG collection with Redis KV stale-while-revalidate caching.',
  tags: ['Integrations'],
  parameters: [
    {
      name: 'username',
      in: 'query',
      required: true,
      schema: { type: 'string' },
    },
    {
      name: 'stats',
      in: 'query',
      required: false,
      schema: { type: 'integer', enum: [0, 1], default: 0 },
      description: 'Include BGG stats when set to 1',
    },
  ],
  responses: {
    '200': { description: 'Parsed collection (fresh, stale, revalidated, or fallback)' },
    '202': { description: 'BGG accepted the request; try again shortly' },
    '400': { description: 'Missing username or invalid stats' },
    '500': { description: 'Proxy failure' },
  },
};

export const openapiQueueExif = {
  summary: 'Queue EXIF generation for an upload',
  description:
    'Admin only. Uses payload.jobs.queue() — do not POST to /api/payload-jobs after Payload 3.89.',
  tags: ['Admin'],
  security: adminSecurity,
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['id', 'collection'],
          properties: {
            id: { type: 'integer' },
            collection: { type: 'string', enum: ['media', 'gallery-images'] },
          },
        },
      },
    },
  },
  responses: {
    '200': { description: 'Job queued' },
    '400': { description: 'Validation error' },
    '401': { description: 'Unauthorized' },
  },
};

export const openapiEmailPreview = {
  summary: 'Render email templates with example data',
  description:
    'Admin only. Omit `template` to list ids. Pass `template` to render HTML with PreviewProps.',
  tags: ['Admin'],
  security: adminSecurity,
  parameters: [
    {
      name: 'template',
      in: 'query',
      required: false,
      schema: { type: 'string' },
      description:
        'Template id: contact-form, reset-password, verify-account, product-request-admin, product-request-available',
    },
  ],
  responses: {
    '200': { description: 'Template list or rendered HTML' },
    '401': { description: 'Unauthorized' },
    '404': { description: 'Unknown template' },
  },
};

export const openapiListenbrainzNowPlaying = {
  summary: 'ListenBrainz now playing',
  description:
    'Public. Returns the track playing now on ListenBrainz, or the most recent listen, with Redis KV caching.',
  tags: ['Integrations'],
  responses: {
    '200': {
      description: 'Now-playing payload',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              isPlaying: { type: 'boolean' },
              track: { nullable: true },
            },
          },
        },
      },
    },
    '502': { description: 'Upstream ListenBrainz error' },
    '503': { description: 'ListenBrainz username not configured' },
  },
};

export const openapiListenbrainzRecent = {
  summary: 'ListenBrainz recent listens',
  description:
    'Public. The most recent listens with album art, the all-time listen count and the date of the oldest listen, with Redis KV caching (60s).',
  tags: ['Integrations'],
  parameters: [
    {
      name: 'count',
      in: 'query',
      required: false,
      schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
    },
  ],
  responses: {
    '200': {
      description: 'Recent listens',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              totalListens: { type: 'integer', nullable: true },
              firstListenAt: { type: 'integer', nullable: true },
              listens: { type: 'array', items: { type: 'object' } },
            },
          },
        },
      },
    },
    '502': { description: 'Upstream ListenBrainz error' },
    '503': { description: 'ListenBrainz username not configured' },
  },
};

export const openapiMusicAssistantWebhook = {
  summary: 'Music Assistant webhook receiver',
  description:
    'Receives events from the Music Assistant "Webhook events" plugin. Requests must carry X-MA-Timestamp and X-MA-Signature, signed with MUSIC_ASSISTANT_WEBHOOK_SECRET. Playback events update the live now-playing state in Redis; embedded artwork (track.image_data) is stored in R2 under music-cache/artwork/. Events are deduplicated on id.',
  tags: ['Integrations'],
  responses: {
    '204': { description: 'Accepted (also for unknown events and versions)' },
    '400': { description: 'Not a Music Assistant event' },
    '401': { description: 'Missing or invalid signature' },
    '413': { description: 'Body too large' },
    '500': { description: 'Processing failed; the plugin retries' },
    '503': { description: 'MUSIC_ASSISTANT_WEBHOOK_SECRET is not set' },
  },
};

export const openapiMusicAssistantArtwork = {
  summary: 'Music Assistant artwork',
  description:
    'Public. Artwork stored from Music Assistant webhooks, by content hash. Cached as immutable.',
  tags: ['Integrations'],
  parameters: [
    {
      name: 'file',
      in: 'path',
      required: true,
      schema: { type: 'string', pattern: '^[0-9a-f]{64}\\.(jpg|png|webp)$' },
    },
  ],
  responses: {
    '200': { description: 'The image' },
    '404': { description: 'Unknown file' },
    '502': { description: 'Storage error' },
  },
};

export const openapiMusicAssistantNowPlaying = {
  summary: 'Music Assistant now playing',
  description:
    'Public. Snapshot of what each Music Assistant player is playing, kept from the webhooks. `current` is the player playing most recently, else the one that last played something. Progress: `now - track.startedAt` while state is playing.',
  tags: ['Integrations'],
  responses: {
    '200': { description: '{ isPlaying, current, players[] }' },
    '503': { description: 'Redis unavailable' },
  },
};

export const openapiMusicAssistantNowPlayingStream = {
  summary: 'Music Assistant now playing (live)',
  description:
    'Public. Server-Sent Events: a `now-playing` event carrying the same snapshot as GET /api/music-assistant/now-playing on connect and after every change, plus a keep-alive comment every 25 s. Use `new EventSource(url)`.',
  tags: ['Integrations'],
  responses: {
    '200': { description: 'text/event-stream' },
  },
};

export const openapiListenbrainzStats = {
  summary: 'ListenBrainz listening stats',
  description:
    'Public. Top artists, albums and tracks, listening activity and an hour-of-week grid for a range, with Redis KV caching (1h). Lists are null while ListenBrainz has not calculated the range yet.',
  tags: ['Integrations'],
  parameters: [
    {
      name: 'range',
      in: 'query',
      required: false,
      schema: {
        type: 'string',
        enum: ['this_week', 'this_month', 'this_year', 'all_time'],
        default: 'this_month',
      },
    },
  ],
  responses: {
    '200': { description: 'Stats for the range' },
    '502': { description: 'Upstream ListenBrainz error' },
    '503': { description: 'ListenBrainz username not configured' },
  },
};

const pinnedItemSchema = {
  type: 'object' as const,
  required: ['slug', 'type', 'order'],
  properties: {
    slug: { type: 'string' as const },
    type: { type: 'string' as const, enum: ['collection', 'global', 'custom'] },
    order: { type: 'integer' as const },
  },
};

/**
 * Next.js App Router routes required by `payload-sidebar-plugin` (and our jobs badge).
 * Documented via extension because they are not Payload endpoints.
 */
export const navRoutesExtension: OpenApiExtension = {
  tags: [
    {
      name: 'Admin Nav',
      description:
        'App Router routes for payload-sidebar-plugin pinned nav (`pinnedStorage: preferences`) and the jobs badge. Same-origin admin session required.',
    },
  ],
  paths: {
    '/nav/pinned': {
      get: {
        summary: 'List pinned sidebar items',
        tags: ['Admin Nav'],
        security: adminSecurity,
        responses: {
          '200': {
            description: 'Pinned items for the current user (empty when unauthenticated)',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    pinnedItems: { type: 'array', items: pinnedItemSchema },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/nav/pin': {
      post: {
        summary: 'Pin a sidebar item',
        tags: ['Admin Nav'],
        security: adminSecurity,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['slug', 'type'],
                properties: {
                  slug: { type: 'string' },
                  type: { type: 'string', enum: ['collection', 'global', 'custom'] },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Pinned (or already pinned)' },
          '401': { description: 'Unauthorized' },
        },
      },
    },
    '/nav/unpin': {
      post: {
        summary: 'Unpin a sidebar item',
        tags: ['Admin Nav'],
        security: adminSecurity,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['slug', 'type'],
                properties: {
                  slug: { type: 'string' },
                  type: { type: 'string', enum: ['collection', 'global', 'custom'] },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Unpinned' },
          '401': { description: 'Unauthorized' },
        },
      },
    },
    '/nav/reorder': {
      post: {
        summary: 'Reorder pinned sidebar items',
        tags: ['Admin Nav'],
        security: adminSecurity,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['items'],
                properties: {
                  items: { type: 'array', items: pinnedItemSchema },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Reordered' },
          '401': { description: 'Unauthorized' },
        },
      },
    },
    '/nav/jobs': {
      get: {
        summary: 'Count active Payload jobs',
        description: 'Used by NavBadgeProvider for the jobs sidebar badge.',
        tags: ['Admin Nav'],
        security: adminSecurity,
        responses: {
          '200': {
            description: 'Active jobs count (0 when unauthenticated)',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};
