// storage-adapter-import-placeholder
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { S3Client } from '@aws-sdk/client-s3';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { redisKVAdapter } from '@payloadcms/kv-redis';
import path from 'path';
import { buildConfig, PayloadRequest, Where } from 'payload';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import { resendAdapter } from '@payloadcms/email-resend';
import { GalleryAlbums } from './collections/Gallery/Album';
import { GalleryCategories } from './collections/Gallery/Categories';
import { GalleryImages } from './collections/Gallery/Image';
import { GalleryMasters } from './collections/Gallery/Master';
import { GalleryProductRequests } from './collections/Gallery/ProductRequest';
import { GalleryTags } from './collections/Gallery/Tags';
import { Gardens } from './collections/Gardens';
import { MapMarkers } from './collections/Map';
import { Media } from './collections/Media/Media';
import { Kits } from './collections/Models/Kits';
import { Manufacturers } from './collections/Models/Manufacturers';
import { Models } from './collections/Models/Models';
import { ModelTimeEntries } from './collections/Models/TimeEntries';
import { Scales } from './collections/Models/Scales';
import { ModelsTags } from './collections/Models/Tags';
import { Pages } from './collections/Pages';
import { PostsCategories } from './collections/Posts/Categories';
import { Posts } from './collections/Posts/Posts';
import { PostsTags } from './collections/Posts/Tags';
import { ProjectsCategories } from './collections/Projects/Categories';
import { Projects } from './collections/Projects/Projects';
import { ProjectsTechnologies } from './collections/Projects/Technologies';
import { Users } from './collections/Users';
import { defaultLexical } from './fields/defaultLexical';
import { SiteMeta } from './globals/site-meta';
import { SiteNavigation } from './globals/site-navigation';
import { SiteSettings } from './globals/site-settings';
import { SocialDestinations } from './globals/social-destinations';
import { plugins } from './plugins';
import { bggCollectionHandler } from './endpoints/bgg-collection';
import {
  accountLinkMedusaCompleteHandler,
  accountLinkMedusaLookupHandler,
  accountLinkMedusaUnlinkHandler,
  accountLinkShopConfirmHandler,
  accountLinkShopStartHandler,
  accountLinkShopStatusHandler,
  accountLinkShopUnlinkHandler,
} from './endpoints/account-link';
import { frontendOauthContinueHandler } from './endpoints/frontend-oauth-continue';
import { frontendOauthExchangeHandler } from './endpoints/frontend-oauth-exchange';
import { frontendOauthStartHandler } from './endpoints/frontend-oauth-start';
import {
  modelTimeStartHandler,
  modelTimeStatusHandler,
  modelTimeStopHandler,
} from './endpoints/model-time';
import { contactFormHandler } from './endpoints/contact-form';
import { galleryProductRequestHandler } from './endpoints/gallery-product-request';
import { galleryImageTrackingHandler } from './endpoints/gallery-image-tracking';
import {
  listenbrainzRecentHandler,
  listenbrainzStatsHandler,
} from './endpoints/listenbrainz-listening';
import { listenbrainzNowPlayingHandler } from './endpoints/listenbrainz-now-playing';
import { musicAssistantArtworkHandler } from './endpoints/music-assistant-artwork';
import {
  musicAssistantNowPlayingHandler,
  musicAssistantNowPlayingStreamHandler,
} from './endpoints/music-assistant-now-playing';
import { musicAssistantWebhookHandler } from './endpoints/music-assistant-webhook';
import { emailPreviewHandler } from './endpoints/email-preview';
import { queueExifHandler } from './endpoints/queue-exif';
import {
  medusaCollectionCreateHandler,
  medusaCollectionsHandler,
  medusaOfferingSetsHandler,
  medusaProductCreateHandler,
  medusaProductDeleteHandler,
  medusaProductNotifyWaitlistHandler,
  medusaProductSetStatusHandler,
  medusaProductStatusHandler,
  medusaProductUpdateHandler,
  medusaSalesChannelsHandler,
  medusaShippingProfilesHandler,
} from './endpoints/medusa-commerce';
import {
  openapiBggCollection,
  openapiModelTimeStart,
  openapiModelTimeStatus,
  openapiModelTimeStop,
  openapiContactForm,
  openapiGalleryProductRequest,
  openapiGalleryImageTracking,
  openapiHealth,
  openapiListenbrainzNowPlaying,
  openapiListenbrainzRecent,
  openapiListenbrainzStats,
  openapiMusicAssistantArtwork,
  openapiMusicAssistantNowPlaying,
  openapiMusicAssistantNowPlayingStream,
  openapiMusicAssistantWebhook,
  openapiEmailPreview,
  openapiQueueExif,
  openapiMedusaCollectionsGet,
  openapiMedusaCollectionsPost,
  openapiMedusaOfferingSets,
  openapiMedusaProductCreate,
  openapiMedusaProductDelete,
  openapiMedusaProductNotifyWaitlist,
  openapiMedusaProductStatusGet,
  openapiMedusaProductStatusPost,
  openapiMedusaProductUpdate,
  openapiMedusaSalesChannels,
  openapiMedusaShippingProfiles,
} from './endpoints/openapi-docs';
import ExifReader from 'exifreader';
import { render } from '@react-email/render';
import React from 'react';
import { ContactFormEmail } from '../emails/contact-form';
import { safeEmailSubjectLine } from './utilities/sanitizeContactForm';
import { ResetPasswordEmail } from '../emails/reset-password';
import { VerifyAccountEmail } from '../emails/verify-account';
import {
  sendProductRequestAdminEmailTask,
  sendProductRequestAvailableEmailTask,
} from './jobs/productRequestEmails';
import { sendPublishAnnounceTask } from './jobs/sendPublishAnnounce';
import {
  publishAnnounceDestinationsHandler,
  publishAnnounceSendHandler,
  publishAnnounceSkipHandler,
  publishAnnounceTestHandler,
} from './endpoints/publish-announce';
import { secretsDecryptHandler } from './endpoints/secrets-decrypt';
import {
  socialOauthCallbackHandler,
  socialOauthCallbackUrlHandler,
  socialOauthStartHandler,
} from './endpoints/social-destination-oauth';
import { allowedRoles } from './access/methods/allowedRoles';
import { trustedOriginsArray } from './lib/auth/trustedOrigins';
import { sanitizeExifForStorage } from './utilities/sanitizeExif';
import { DEFAULT_FROM_ADDRESS, DEFAULT_FROM_NAME, emailFrom } from './utilities/emailFrom';
import { cmsBaseUrl } from './utilities/productRequestUrls';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

export default buildConfig({
  email: resendAdapter({
    defaultFromAddress: DEFAULT_FROM_ADDRESS,
    defaultFromName: DEFAULT_FROM_NAME,
    apiKey: process.env.RESEND_API_KEY || '',
  }),
  endpoints: [
    {
      path: '/health',
      method: 'get',
      handler: async (req: PayloadRequest) => {
        try {
          // Tests database connectivity
          await req.payload.find({
            collection: 'users',
            limit: 1,
          });
          const response = {
            healthStatus: 'healthy',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            database: 'connected',
          };

          return Response.json(response, { status: 200 });
        } catch (error) {
          const response = {
            healthStatus: 'unhealthy',
            error: error instanceof Error ? error.message : 'Unknown error',
            timestamp: new Date().toISOString(),
            database: 'disconnected',
          };

          return Response.json(response, { status: 500 });
        }
      },
      custom: { openapi: openapiHealth },
    },
    {
      path: '/contact-form',
      method: 'post',
      handler: contactFormHandler,
      custom: { openapi: openapiContactForm },
    },
    {
      path: '/publish-announce/destinations',
      method: 'get',
      handler: publishAnnounceDestinationsHandler,
    },
    {
      path: '/publish-announce',
      method: 'post',
      handler: publishAnnounceSendHandler,
    },
    {
      path: '/publish-announce/skip',
      method: 'post',
      handler: publishAnnounceSkipHandler,
    },
    {
      path: '/publish-announce/test',
      method: 'post',
      handler: publishAnnounceTestHandler,
    },
    {
      path: '/secrets/decrypt',
      method: 'post',
      handler: secretsDecryptHandler,
    },
    {
      path: '/social-destinations/oauth/callback-url',
      method: 'get',
      handler: socialOauthCallbackUrlHandler,
    },
    {
      path: '/social-destinations/oauth/start',
      method: 'get',
      handler: socialOauthStartHandler,
    },
    {
      path: '/social-destinations/oauth/callback',
      method: 'get',
      handler: socialOauthCallbackHandler,
    },
    {
      path: '/account-link/medusa/lookup',
      method: 'post',
      handler: accountLinkMedusaLookupHandler,
    },
    {
      path: '/account-link/medusa/complete',
      method: 'post',
      handler: accountLinkMedusaCompleteHandler,
    },
    {
      path: '/account-link/medusa/unlink',
      method: 'post',
      handler: accountLinkMedusaUnlinkHandler,
    },
    {
      path: '/account-link/shop/status',
      method: 'get',
      handler: accountLinkShopStatusHandler,
    },
    {
      path: '/account-link/shop/start',
      method: 'post',
      handler: accountLinkShopStartHandler,
    },
    {
      path: '/account-link/shop/confirm',
      method: 'post',
      handler: accountLinkShopConfirmHandler,
    },
    {
      path: '/account-link/shop/unlink',
      method: 'post',
      handler: accountLinkShopUnlinkHandler,
    },
    {
      path: '/gallery-product-request',
      method: 'post',
      handler: galleryProductRequestHandler,
      custom: { openapi: openapiGalleryProductRequest },
    },
    {
      path: '/frontend-oauth-start',
      method: 'get',
      handler: frontendOauthStartHandler,
    },
    {
      path: '/frontend-oauth-continue',
      method: 'get',
      handler: frontendOauthContinueHandler,
    },
    {
      path: '/frontend-oauth-exchange',
      method: 'post',
      handler: frontendOauthExchangeHandler,
    },
    {
      path: '/gallery-image-tracking',
      method: 'post',
      handler: galleryImageTrackingHandler,
      custom: { openapi: openapiGalleryImageTracking },
    },
    {
      path: '/medusa/product/status',
      method: 'get',
      handler: medusaProductStatusHandler,
      custom: { openapi: openapiMedusaProductStatusGet },
    },
    {
      path: '/medusa/product/status',
      method: 'post',
      handler: medusaProductSetStatusHandler,
      custom: { openapi: openapiMedusaProductStatusPost },
    },
    {
      path: '/medusa/product/notify-waitlist',
      method: 'post',
      handler: medusaProductNotifyWaitlistHandler,
      custom: { openapi: openapiMedusaProductNotifyWaitlist },
    },
    {
      path: '/medusa/product/create',
      method: 'post',
      handler: medusaProductCreateHandler,
      custom: { openapi: openapiMedusaProductCreate },
    },
    {
      path: '/medusa/product/update',
      method: 'post',
      handler: medusaProductUpdateHandler,
      custom: { openapi: openapiMedusaProductUpdate },
    },
    {
      path: '/medusa/product/delete',
      method: 'post',
      handler: medusaProductDeleteHandler,
      custom: { openapi: openapiMedusaProductDelete },
    },
    {
      path: '/medusa/collections',
      method: 'get',
      handler: medusaCollectionsHandler,
      custom: { openapi: openapiMedusaCollectionsGet },
    },
    {
      path: '/medusa/collections',
      method: 'post',
      handler: medusaCollectionCreateHandler,
      custom: { openapi: openapiMedusaCollectionsPost },
    },
    {
      path: '/medusa/sales-channels',
      method: 'get',
      handler: medusaSalesChannelsHandler,
      custom: { openapi: openapiMedusaSalesChannels },
    },
    {
      path: '/medusa/offering-sets',
      method: 'get',
      handler: medusaOfferingSetsHandler,
      custom: { openapi: openapiMedusaOfferingSets },
    },
    {
      path: '/medusa/shipping-profiles',
      method: 'get',
      handler: medusaShippingProfilesHandler,
      custom: { openapi: openapiMedusaShippingProfiles },
    },
    {
      path: '/model-time/timer',
      method: 'get',
      handler: modelTimeStatusHandler,
      custom: { openapi: openapiModelTimeStatus },
    },
    {
      path: '/model-time/timer/start',
      method: 'post',
      handler: modelTimeStartHandler,
      custom: { openapi: openapiModelTimeStart },
    },
    {
      path: '/model-time/timer/stop',
      method: 'post',
      handler: modelTimeStopHandler,
      custom: { openapi: openapiModelTimeStop },
    },
    {
      path: '/bgg/collection',
      method: 'get',
      handler: bggCollectionHandler,
      custom: { openapi: openapiBggCollection },
    },
    {
      path: '/listenbrainz/now-playing',
      method: 'get',
      handler: listenbrainzNowPlayingHandler,
      custom: { openapi: openapiListenbrainzNowPlaying },
    },
    {
      path: '/listenbrainz/recent',
      method: 'get',
      handler: listenbrainzRecentHandler,
      custom: { openapi: openapiListenbrainzRecent },
    },
    {
      path: '/listenbrainz/stats',
      method: 'get',
      handler: listenbrainzStatsHandler,
      custom: { openapi: openapiListenbrainzStats },
    },
    {
      path: '/music-assistant/webhook',
      method: 'post',
      handler: musicAssistantWebhookHandler,
      custom: { openapi: openapiMusicAssistantWebhook },
    },
    {
      path: '/music-assistant/artwork/:file',
      method: 'get',
      handler: musicAssistantArtworkHandler,
      custom: { openapi: openapiMusicAssistantArtwork },
    },
    {
      path: '/music-assistant/now-playing',
      method: 'get',
      handler: musicAssistantNowPlayingHandler,
      custom: { openapi: openapiMusicAssistantNowPlaying },
    },
    {
      path: '/music-assistant/now-playing/stream',
      method: 'get',
      handler: musicAssistantNowPlayingStreamHandler,
      custom: { openapi: openapiMusicAssistantNowPlayingStream },
    },
    {
      path: '/email-preview',
      method: 'get',
      handler: emailPreviewHandler,
      custom: { openapi: openapiEmailPreview },
    },
    {
      path: '/queue-exif',
      method: 'post',
      handler: queueExifHandler,
      custom: { openapi: openapiQueueExif },
    },
  ],
  kv: redisKVAdapter({
    keyPrefix: 'payload:',
    redisURL: process.env.REDIS_URL || '',
  }),
  telemetry: false,
  cors: trustedOriginsArray,
  csrf: trustedOriginsArray,
  admin: {
    user: 'users',
    meta: {
      titleSuffix: '- ItsMillerTime CMS',
      description: 'The content manager behind itsmillertime.dev. For site administrators only.',
      icons: [
        { rel: 'icon', type: 'image/png', sizes: '32x32', url: '/branding/favicon_32x32.png' },
      ],
      // Without these, Payload's "Payload App" defaults and a localhost image URL are served.
      defaultOGImageType: 'off',
      openGraph: {
        siteName: 'ItsMillerTime CMS',
        description: 'The content manager behind itsmillertime.dev. For site administrators only.',
        images: [
          {
            url: `${cmsBaseUrl()}/branding/logo_300.png`,
            width: 300,
            height: 300,
            alt: 'ItsMillerTime logo',
          },
        ],
      },
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    dashboard: {
      widgets: [
        {
          slug: 'site-analytics',
          Component: '@/components/Dashboard/widgets/AnalyticsWidget',
          minWidth: 'medium',
          maxWidth: 'full',
        },
        {
          slug: 'recent-content',
          Component: '@/components/Dashboard/widgets/RecentContentWidget',
          minWidth: 'small',
          maxWidth: 'medium',
          fields: [
            {
              name: 'title',
              type: 'text',
              required: true,
            },
            {
              name: 'collection',
              type: 'select',
              required: true,
              options: [
                { label: 'Posts', value: 'posts' },
                { label: 'Models', value: 'models' },
                { label: 'Gallery Albums', value: 'gallery-albums' },
                { label: 'Media', value: 'media' },
              ],
            },
            {
              name: 'icon',
              type: 'text',
              required: true,
            },
          ],
        },
        {
          slug: 'deploy-version',
          Component: '@/components/Dashboard/widgets/DeployVersionWidget',
          minWidth: 'small',
          maxWidth: 'full',
        },
      ],
      defaultLayout: () => [
        { widgetSlug: 'collections', width: 'full' },
        { widgetSlug: 'site-analytics', width: 'full' },
        {
          widgetSlug: 'recent-content',
          width: 'small',
          data: {
            title: 'Recent Posts',
            collection: 'posts',
            icon: 'file-text',
          },
        },
        {
          widgetSlug: 'recent-content',
          width: 'small',
          data: {
            title: 'Recent Models',
            collection: 'models',
            icon: 'plane',
          },
        },
        {
          widgetSlug: 'recent-content',
          width: 'small',
          data: {
            title: 'Recent Albums',
            collection: 'gallery-albums',
            icon: 'images',
          },
        },
        {
          widgetSlug: 'recent-content',
          width: 'small',
          data: {
            title: 'Recent Media',
            collection: 'media',
            icon: 'image',
          },
        },
        { widgetSlug: 'deploy-version', width: 'full' },
      ],
    },
    components: {
      providers: ['@/components/NavBadgeProvider'],
      views: {
        bgg: {
          Component: '@/components/BGG',
          path: '/bgg',
        },
        listening: {
          Component: '@/components/Listening',
          path: '/listening',
        },
      },
    },
  },
  folders: {
    collectionSpecific: true,
    browseByFolder: false,
  },
  globals: [SiteMeta, SiteNavigation, SiteSettings, SocialDestinations],
  collections: [
    MapMarkers,
    Users,
    Media,
    Posts,
    PostsCategories,
    PostsTags,
    Pages,
    GalleryAlbums,
    GalleryImages,
    GalleryMasters,
    GalleryProductRequests,
    GalleryTags,
    GalleryCategories,
    Gardens,
    Kits,
    Scales,
    Manufacturers,
    ModelsTags,
    Models,
    ModelTimeEntries,
    Projects,
    ProjectsCategories,
    ProjectsTechnologies,
  ],
  editor: defaultLexical,
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URI || '',
    },
    migrationDir: path.resolve(dirname, 'migrations'),
  }),
  sharp,
  plugins: plugins,
  upload: {
    abortOnLimit: true,
    // Payload 3.90 caps multipart requests at 50MB unless this is raised.
    requestSizeLimit: 5 * 1024 * 1024 * 1024, // 5GB, match fileSize
    limits: {
      fileSize: 5 * 1024 * 1024 * 1024, // 5GB
    },
  },
  jobs: {
    // 3.89+: dedicated queue/run/cancel APIs (not collection CRUD). Default is "any logged-in user".
    access: {
      queue: allowedRoles(['admin']),
      run: allowedRoles(['admin']),
      cancel: allowedRoles(['admin']),
    },
    jobsCollectionOverrides: ({ defaultJobsCollection }) => {
      if (!defaultJobsCollection.admin) {
        defaultJobsCollection.admin = {};
      }

      defaultJobsCollection.admin.hidden = false;
      // 3.89 denies payload-jobs CRUD by default. Admin list needs read; keep writes denied.
      defaultJobsCollection.access = {
        ...defaultJobsCollection.access,
        read: allowedRoles(['admin']),
      };
      return defaultJobsCollection;
    },
    tasks: [
      {
        slug: 'generateImageEXIF',
        retries: 5,
        inputSchema: [
          {
            name: 'id',
            type: 'number',
            required: true,
          },
          {
            name: 'collection',
            type: 'text',
            required: true,
          },
        ],
        handler: async ({ input, req }) => {
          try {
            console.log(`Start of EXIF generation task for ${input.collection} - ${input.id}`);

            const image = await req.payload.findByID({
              collection: input.collection,
              id: input.id,
              overrideAccess: true,
            });

            // If the field isn't empty its already been generated, no need to proceed
            if (image.exif && image.exif !== null && image.exif !== undefined) {
              console.log('EXIF already generated');
              return {
                output: {
                  exifGenerated: false,
                  error: 'EXIF already generated',
                },
              };
            }

            // Now get the image file from payload storage so we can use that
            if (!image.filename) {
              console.log(`Image ${image.id} filename not found`);
              return {
                output: {
                  exifGenerated: false,
                  error: 'Image filename not found',
                },
              };
            }

            // Skip SVG - no EXIF in vector graphics
            const mimeType = (image as { mimeType?: string }).mimeType ?? '';
            const filename = image.filename ?? '';
            if (mimeType === 'image/svg+xml' || filename.toLowerCase().endsWith('.svg')) {
              await req.payload.update({
                collection: input.collection,
                id: image.id,
                data: { exif: { _skipped: 'svg' } },
                overrideAccess: true,
              });
              return {
                output: {
                  exifGenerated: false,
                  error: 'SVG has no EXIF',
                  skipped: true,
                },
              };
            }

            // Access storage through req.payload (storage may not be in TypeScript types but is available at runtime)
            const storage = (req.payload as any).storage;
            let fileBuffer: Buffer | null = null;

            if (storage) {
              // Use payload.storage to read the file
              fileBuffer = await storage.read({
                collection: input.collection,
                filename: image.filename,
              });
            } else {
              // Fallback: try URL fetch first, then S3 direct read (bypasses access control for NSFW etc.)
              if (image.url) {
                console.log(
                  `Fetching image from ${process.env.NEXT_PUBLIC_SERVER_URL}${image.url}`,
                );
                const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URL}${image.url}`);
                if (response.ok) {
                  fileBuffer = Buffer.from(await response.arrayBuffer());
                  console.log('Image fetched from URL');
                } else {
                  console.log(`URL fetch failed: ${response.statusText}, trying S3 direct read`);
                }
              }
              if (!fileBuffer) {
                // Read directly from S3/R2 - bypasses HTTP access control (e.g. NSFW)
                const bucket = process.env.CLOUDFLARE_BUCKET;
                const endpoint = process.env.CLOUDFLARE_ENDPOINT;
                const accessKey = process.env.CLOUDFLARE_ACCESS_KEY;
                const secretKey = process.env.CLOUDFLARE_SECRET_KEY;
                const region = process.env.CLOUDFLARE_REGION;
                if (!bucket || !endpoint || !accessKey || !secretKey || !region) {
                  return {
                    output: {
                      exifGenerated: false,
                      error: 'Storage not available, URL fetch failed, and S3 env vars missing',
                    },
                  };
                }
                const prefix = (image as { prefix?: string }).prefix ?? '';
                const key = path.posix.join(prefix, filename);
                const s3 = new S3Client({
                  endpoint,
                  region,
                  credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
                });
                const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
                const chunks: Uint8Array[] = [];
                if (obj.Body) {
                  for await (const chunk of obj.Body as AsyncIterable<Uint8Array>) {
                    chunks.push(chunk);
                  }
                  fileBuffer = Buffer.concat(chunks);
                  console.log('Image read from S3');
                } else {
                  return {
                    output: {
                      exifGenerated: false,
                      error: 'S3 object has no body',
                    },
                  };
                }
              }
            }

            if (!fileBuffer) {
              return {
                output: {
                  exifGenerated: false,
                  error: 'Could not read image file',
                },
              };
            }

            // Now get the EXIF
            console.log('Loading EXIF from buffer');
            let rawExif: any;
            try {
              rawExif = (await ExifReader.load(fileBuffer, { async: true, expanded: true })) as any;
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              const isInvalidFormat =
                msg.includes('Invalid image format') ||
                msg.toLowerCase().includes('invalid') ||
                msg.toLowerCase().includes('unsupported');
              if (isInvalidFormat) {
                await req.payload.update({
                  collection: input.collection,
                  id: image.id,
                  data: { exif: { _skipped: 'invalid_format' } },
                  overrideAccess: true,
                });
                return {
                  output: {
                    exifGenerated: false,
                    error: msg,
                    skipped: true,
                  },
                };
              }
              throw err;
            }

            // Sanitize before persist:
            // - PostgreSQL JSON rejects \u0000 (common at end of XMP packets)
            // - ExifReader expanded output includes Thumbnail/MakerNote binary that can be
            //   hundreds of KB–MB and blow past Next.js Server Action body limits on admin save
            const exif = sanitizeExifForStorage(rawExif);

            // Update the image with the EXIF data
            console.log('Updating image with EXIF data');
            await req.payload.update({
              collection: input.collection,
              id: image.id,
              data: {
                exif,
              },
              overrideAccess: true,
            });

            return {
              output: {
                exifGenerated: true,
              },
            };
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err ?? 'Unknown error');
            console.error('[generateImageEXIF]', message, err);
            throw new Error(`generateImageEXIF failed: ${message}`);
          }
        },
      },
      {
        slug: 'queueMissingEXIF',
        retries: 1,
        inputSchema: [],
        schedule: [
          {
            cron: '0 0 * * * *', // Every hour
            queue: 'default',
          },
        ],
        handler: async ({ req }) => {
          try {
            const collections = ['media', 'gallery-images'] as const;
            let queued = 0;

            for (const collection of collections) {
              const where: Where =
                collection === 'media'
                  ? { exif: { equals: null }, mimeType: { like: 'image%' } }
                  : { exif: { equals: null } };

              let page = 1;
              const limit = 50;
              let hasMore = true;

              while (hasMore) {
                const result = await req.payload.find({
                  collection,
                  where,
                  limit,
                  page,
                  depth: 0,
                  overrideAccess: true,
                });

                for (const doc of result.docs) {
                  await req.payload.jobs.queue({
                    task: 'generateImageEXIF',
                    input: { id: doc.id, collection },
                    queue: 'exif',
                  });
                  queued++;
                }

                hasMore = result.hasNextPage;
                page++;
              }
            }

            return { output: { queued } };
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err ?? 'Unknown error');
            console.error('[queueMissingEXIF]', message, err);
            throw new Error(`queueMissingEXIF failed: ${message}`);
          }
        },
      },
      {
        slug: 'sendResetPasswordEmail',
        retries: 3,
        inputSchema: [
          { name: 'user', type: 'json', required: true },
          { name: 'url', type: 'text', required: true },
        ],
        handler: async ({ input, req }) => {
          try {
            if (!process.env.RESEND_API_KEY) {
              throw new Error('RESEND_API_KEY environment variable is not set');
            }
            const user = input.user as { email?: string; name?: string };
            if (!user?.email) {
              throw new Error('sendResetPasswordEmail: user.email is required');
            }
            const emailAdapter = req.payload?.email;
            if (!emailAdapter?.sendEmail) {
              throw new Error('sendResetPasswordEmail: email adapter not available');
            }
            const html = await render(
              React.createElement(ResetPasswordEmail, {
                url: input.url,
                userName: user.name,
              }),
            );
            await emailAdapter.sendEmail({
              from: emailFrom.cms,
              to: user.email,
              subject: 'Reset your password',
              html,
            });
            return { output: { sent: true } };
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err ?? 'Unknown error');
            console.error('[sendResetPasswordEmail]', message, err);
            throw new Error(`sendResetPasswordEmail failed: ${message}`);
          }
        },
      },
      {
        slug: 'sendVerificationEmail',
        retries: 3,
        inputSchema: [
          { name: 'user', type: 'json', required: true },
          { name: 'url', type: 'text', required: true },
        ],
        handler: async ({ input, req }) => {
          try {
            if (!process.env.RESEND_API_KEY) {
              throw new Error('RESEND_API_KEY environment variable is not set');
            }
            const user = input.user as { email?: string; name?: string };
            if (!user?.email) {
              throw new Error('sendVerificationEmail: user.email is required');
            }
            const emailAdapter = req.payload?.email;
            if (!emailAdapter?.sendEmail) {
              throw new Error('sendVerificationEmail: email adapter not available');
            }
            const html = await render(
              React.createElement(VerifyAccountEmail, {
                url: input.url,
                userName: user.name,
              }),
            );
            await emailAdapter.sendEmail({
              from: emailFrom.cms,
              to: user.email,
              subject: 'Verify your email',
              html,
            });
            return { output: { sent: true } };
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err ?? 'Unknown error');
            console.error('[sendVerificationEmail]', message, err);
            throw new Error(`sendVerificationEmail failed: ${message}`);
          }
        },
      },
      {
        slug: 'sendContactFormEmail',
        retries: 3,
        inputSchema: [
          {
            name: 'senderName',
            type: 'text',
            required: true,
            maxLength: 200,
          },
          {
            name: 'senderEmail',
            type: 'text',
            required: true,
            maxLength: 320,
          },
          {
            name: 'message',
            type: 'text',
            required: true,
            maxLength: 20000,
          },
        ],
        handler: async ({ input, req }) => {
          try {
            if (!process.env.RESEND_API_KEY) {
              throw new Error('RESEND_API_KEY environment variable is not set');
            }
            const toEmail = process.env.CONTACT_EMAIL;
            if (!toEmail) {
              throw new Error('CONTACT_EMAIL environment variable is not set');
            }
            const senderName = String(input.senderName ?? '').trim();
            const senderEmail = String(input.senderEmail ?? '').trim();
            const message = String(input.message ?? '').trim();
            if (!senderName || !senderEmail || !message) {
              throw new Error(
                'sendContactFormEmail: senderName, senderEmail, and message are required',
              );
            }
            const emailAdapter = req.payload?.email;
            if (!emailAdapter?.sendEmail) {
              throw new Error('sendContactFormEmail: email adapter not available');
            }
            const html = await render(
              React.createElement(ContactFormEmail, {
                senderName,
                senderEmail,
                message,
              }),
            );
            await emailAdapter.sendEmail({
              from: emailFrom.site,
              to: toEmail,
              replyTo: senderEmail,
              subject: safeEmailSubjectLine(senderName),
              html,
            });
            return { output: { sent: true } };
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err ?? 'Unknown error');
            console.error('[sendContactFormEmail]', message, err);
            throw new Error(`sendContactFormEmail failed: ${message}`);
          }
        },
      },
      sendProductRequestAdminEmailTask,
      sendProductRequestAvailableEmailTask,
      sendPublishAnnounceTask,
    ],
    autoRun: [
      {
        cron: '* * * * * *', // Every minute
        queue: 'default',
      },
      {
        cron: '* 0 * * * *', // Every hour
        queue: 'exif',
      },
      {
        cron: '* * * * * *', // Every minute
        queue: 'email',
      },
    ],
  },
});
