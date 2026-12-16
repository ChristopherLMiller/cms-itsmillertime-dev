import { generateDescription } from '@/utilities/generateDescription';
import { generateImage } from '@/utilities/generateImage';
import { generateTitle } from '@/utilities/generateTitle';
import { generateURL } from '@/utilities/generateURL';
import { navRoutesExtension } from '@/endpoints/openapi-docs';
import { searchPlugin } from '@payloadcms/plugin-search';
import { sentryPlugin } from '@payloadcms/plugin-sentry';
import { seoPlugin } from '@payloadcms/plugin-seo';
import { s3Storage } from '@payloadcms/storage-s3';
import { openapi, scalar } from '@seshuk/payload-plugin-openapi';
import * as Sentry from '@sentry/nextjs';
import { mcpPlugin } from './mcp';
import { payloadSidebar } from 'payload-sidebar-plugin';
import { payloadPluginWebhooks } from 'payload-plugin-webhooks';
import { allowedRoles } from '@/access/methods/allowedRoles';
import { Groups } from '@/collections/shared/groups';
import { payloadCmdk } from '@veiag/payload-cmdk';
import type { Plugin } from 'payload';
import { betterAuthPlugin } from './better-auth';
import { payloadPluginAndroidUpload } from 'payload-plugin-android-upload';
import { googlePhotosPlugin } from 'payload-plugin-google-photos';

export const plugins: Plugin[] = [
  ...betterAuthPlugin(),
  mcpPlugin(),
  openapi({
    metadata: {
      title: 'itsmillertime CMS API',
      version: '1.0.0',
      description:
        'REST API for the itsmillertime.dev Payload CMS — collections, globals, auth, and custom integrations.',
    },
    openapiVersion: '3.1',
    interactiveAuth: true,
    extensions: [navRoutesExtension],
    filters: {
      includeJobs: false,
      includeSystem: false,
    },
  }),
  scalar({
    configuration: {
      hideDownloadButton: false,
    },
  }),
  seoPlugin({
    generateTitle: generateTitle,
    generateURL: generateURL,
    generateDescription: generateDescription,
    generateImage: generateImage,
  }),
  searchPlugin({
    collections: ['posts', 'pages', 'models', 'gardens'],
    defaultPriorities: {
      posts: 20,
    },
    // The index holds titles of drafts and gardens; the plugin default is public.
    searchOverrides: {
      access: {
        read: allowedRoles(['admin']),
      },
    },
  }),
  sentryPlugin({
    enabled: process.env.NODE_ENV === 'production',
    Sentry,
  }),
  payloadPluginAndroidUpload({
    disabled: false,
    basePath: '/mobile-upload',
  }),
  googlePhotosPlugin({}),
  payloadCmdk({}),
  // Default stream auth uses req.payload.auth — x-api-key works via enableSessionForAPIKeys.
  payloadPluginWebhooks({
    // Event Stream global (SSE config) — admins only (default is any logged-in user).
    access: {
      read: allowedRoles(['admin']),
      update: allowedRoles(['admin']),
    },
    // 1.3.0 outbound webhooks: webhook-endpoints + webhook-deliveries collections and a
    // `deliverWebhook` task on the `webhooks` queue (autoRun every minute in-process).
    outbound: {
      access: allowedRoles(['admin']),
      // Let admins pick a dedicated low-privilege "Run as" user for external services.
      assignRunAs: allowedRoles(['admin']),
    },
  }),
  payloadSidebar({
    groupOrder: {
      [Groups.media]: 1,
      [Groups.blog]: 2,
      [Groups.models]: 3,
      [Groups.galleries]: 4,
      [Groups.pages]: 5,
      [Groups.authentication]: 6,
      [Groups.global]: 7,
      [Groups.misc]: 8,
    },
    icons: {
      posts: 'file-pen',
      'posts-categories': 'folder',
      'posts-tags': 'tag',
      kits: 'box',
      scales: 'scale',
      manufacturers: 'factory',
      models: 'airplane',
      'model-time-entries': 'timer',
      'models-tags': 'tag',
      'gallery-albums': 'images',
      'gallery-images': 'image',
      'gallery-masters': 'lock',
      'gallery-tags': 'tag',
      'gallery-product-requests': 'bell',
      'gallery-categories': 'folder',
      pages: 'page',
      users: 'user',
      roles: 'users',
      'site-meta': 'layout',
      'site-navigation': 'globe',
      'site-settings': 'settings',
      'map-markers': 'map',
      gardens: 'book',
    },
    customLinks: [
      {
        label: 'Frontend',
        href: 'https://www.itsmillertime.dev',
        group: Groups.misc,
        external: true,
      },
      {
        label: 'Plausible',
        href: 'https://plausible.itsmillertime.dev',
        group: Groups.misc,
        icon: 'chart-line',
        external: true,
      },
      {
        label: 'API Docs',
        href: '/api/docs',
        group: Groups.misc,
        icon: 'book-open',
        external: false,
      },
      {
        label: 'Board Games',
        href: '/admin/bgg',
        group: Groups.pages,
        external: false,
      },
      {
        label: 'Listening',
        href: '/admin/listening',
        group: Groups.pages,
        external: false,
      },
    ],
  }),
  s3Storage({
    collections: {
      media: {
        signedDownloads: false,
      },
      'gallery-images': {
        signedDownloads: false,
      },
      'gallery-masters': {
        signedDownloads: true,
      },
    },
    bucket: process.env.CLOUDFLARE_BUCKET as string,
    config: {
      endpoint: process.env.CLOUDFLARE_ENDPOINT as string,
      credentials: {
        accessKeyId: process.env.CLOUDFLARE_ACCESS_KEY as string,
        secretAccessKey: process.env.CLOUDFLARE_SECRET_KEY as string,
      },
      region: process.env.CLOUDFLARE_REGION as string,
    },
  }),
];
