import { withSentryConfig } from '@sentry/nextjs/config';
import { withPayload } from '@payloadcms/next/withPayload';

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['http://localhost:3000', 'http://10.19.136.30:3000'],
  // Media docs with EXIF/XMP (esp. phone photos) routinely exceed the 1MB default
  // when Payload admin saves via Server Actions. Override via SERVER_ACTIONS_BODY_SIZE_LIMIT.
  experimental: {
    serverActions: {
      bodySizeLimit: process.env.SERVER_ACTIONS_BODY_SIZE_LIMIT || '50mb',
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Other sites may not show the admin panel in a frame (clickjacking).
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/',
        // The CMS has no public homepage. Temporary, so browsers don't cache it.
        destination: process.env.NEXT_PUBLIC_FRONTEND_URL || 'https://www.itsmillertime.dev',
        permanent: false,
      },
    ];
  },
};

export default withSentryConfig(withPayload(nextConfig), {
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
    automaticVercelMonitors: true,
  },
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: 'christopherleemiller',
  project: 'payload-cms',

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: '/monitoring',
});
