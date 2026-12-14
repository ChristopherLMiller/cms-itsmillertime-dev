# cms-itsmillertime-dev

The headless CMS powering [itsmillertime.dev](https://www.itsmillertime.dev), built with [Payload CMS 3](https://payloadcms.com/) and [Next.js](https://nextjs.org/).

## Tech Stack

- **CMS**: Payload CMS 3.88
- **Framework**: Next.js 16.3 (App Router)
- **Database**: PostgreSQL (via `@payloadcms/db-postgres`)
- **KV**: Redis (via `@payloadcms/kv-redis`) for BGG / ListenBrainz API route caching
- **Object Storage**: Cloudflare R2 (via `@payloadcms/storage-s3`)
- **Email**: Resend
- **Error Tracking**: Sentry
- **Analytics**: Plausible (self-hosted)
- **Package Manager**: pnpm
- **Rich Text**: Lexical editor

## Collections

| Group | Collections |
|---|---|
| **Blog** | Posts, Categories, Tags |
| **Pages** | Pages |
| **Projects** | Projects, Categories, Technologies |
| **Galleries** | Albums, Images, Categories, Tags |
| **Models** | Models, Kits, Manufacturers, Scales, Tags |
| **Media Library** | Media |
| **Other** | Map Markers, Gardens |
| **Auth** | Users, Roles |

### Globals

- **Site Meta** -- per-path metadata (title, description)
- **Site Navigation** -- navigation structure

## Plugins

| Plugin | Purpose |
|---|---|
| `@payloadcms/plugin-seo` | SEO metadata generation |
| `@payloadcms/plugin-search` | Full-text search across posts, pages, models, and gardens |
| `@payloadcms/plugin-sentry` | Error reporting to Sentry |
| `@payloadcms/plugin-mcp` | MCP server integration |
| `@payloadcms/storage-s3` | Cloudflare R2 file storage |
| `@seshuk/payload-plugin-openapi` | OpenAPI 3.1 spec + Scalar docs UI |
| `payload-plugin-webhooks` | SSE stream + webhook events on collection CRUD (configure in **Webhooks** global) |
| `payload-plugin-google-photos` | Import from Google Photos into upload collections (admin picker) |
| `payload-plugin-android-upload` | Mobile-friendly upload route for gallery/media |
| `payload-sidebar-plugin` | Custom admin sidebar with grouped navigation and icons |
| `@veiag/payload-cmdk` | Command palette (Cmd+K) in the admin panel |
| `@delmaredigital/payload-better-auth` | Better Auth sessions; Authentik OIDC + local email/password + API keys |

## API Documentation

Interactive docs (Scalar) and the generated OpenAPI document:

| URL | Purpose |
|---|---|
| `/api/docs` | Scalar UI |
| `/api/openapi.json` | OpenAPI 3.1 spec |
| `/api/openapi-auth` | Interactive login for the docs UI (JWT) |

Generate a static spec file: `pnpm exec payload openapi:generate`

### Custom routes

Collections, globals, and auth are documented automatically. Custom routes:

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/health` | Public | DB connectivity check |
| `POST` | `/api/contact-form` | Public | Queues contact email job |
| `POST` | `/api/gallery-image-tracking` | Public | Increments gallery tracking counters |
| `GET` | `/api/bgg/collection` | Public | BGG collection proxy (Redis KV cache) |
| `GET` | `/api/listenbrainz/now-playing` | Public | ListenBrainz now-playing (Redis KV cache) |
| `GET` | `/api/listenbrainz/recent` | Public | Recent listens + listen count (Redis KV cache) |
| `GET` | `/api/listenbrainz/stats` | Public | Top artists / albums / tracks and activity for a range (Redis KV cache) |
| `GET` | `/api/medusa/product/status` | Admin | Linked Medusa product status |
| `POST` | `/api/medusa/product/status` | Admin | Set draft/published |
| `POST` | `/api/medusa/product/create` | Admin | Create Medusa product from gallery image |
| `POST` | `/api/medusa/product/update` | Admin | Update Medusa product |
| `POST` | `/api/medusa/product/delete` | Admin | Delete Medusa product |
| `GET` | `/api/medusa/collections` | Admin | List collections |
| `POST` | `/api/medusa/collections` | Admin | Create collection |
| `GET` | `/api/medusa/sales-channels` | Admin | List sales channels |
| `GET` | `/api/medusa/offering-sets` | Admin | List offering sets |
| `GET` | `/api/medusa/shipping-profiles` | Admin | List shipping profiles |
| `GET` | `/api/model-time/timer` | Admin | Running timer (+ model total with `?modelId=`) |
| `POST` | `/api/model-time/timer/start` | Admin | Start timer on a model (not on completed models) |
| `POST` | `/api/model-time/timer/stop` | Admin | Stop the running timer |
| `GET` | `/api/nav/pinned` | Session | Sidebar pins (`payload-sidebar-plugin`) |
| `POST` | `/api/nav/pin` | Session | Pin item |
| `POST` | `/api/nav/unpin` | Session | Unpin item |
| `POST` | `/api/nav/reorder` | Session | Reorder pins |
| `GET` | `/api/nav/jobs` | Session | Active jobs count (sidebar badge) |
| `GET` | `/api/webhooks/stream` | API key / session | SSE stream of collection CRUD events (www cache invalidation) |

Nav routes stay as Next.js App Router handlers (plugin contract). Everything else above is a Payload endpoint.

### Webhook stream (www)

The www frontend connects to `/api/webhooks/stream` with an `x-api-key` header to receive live content-change events. Auth uses Payload’s default stream handler (`req.payload.auth`), which accepts Better Auth API keys when `enableSessionForAPIKeys` is enabled.

In admin, open **Webhooks** and enable the collections/operations you want emitted (typically create/update/delete on posts, pages, globals, etc.).

## Custom Features

- **RBAC Access Control** -- role-based access with visibility and NSFW filters
- **EXIF Extraction** -- background job queue that parses EXIF data from uploaded images using ExifReader
- **BlurHash Generation** -- generates placeholder blurhash strings for images
- **Word Count** -- automatic word count tracking on posts
- **Google Photos import** -- pick photos in admin and copy originals into upload collections
- **Webhook SSE stream** -- push collection change events to connected www clients
- **Slug Field** -- auto-generated URL slugs from titles
- **Custom Dashboard** -- analytics dashboard with Plausible integration
- **BGG Integration** -- Board Game Geek collection viewer in the admin panel
- **Model Time Tracking** -- built-in start/stop timers and time entries per model

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm 9+
- PostgreSQL
- Redis

### Environment Variables

Create a `.env` file in the project root:

```env
# Database
DATABASE_URI=postgresql://user:password@localhost:5432/payload

# Payload
PAYLOAD_SECRET=your-secret-here
NEXT_PUBLIC_SERVER_URL=http://localhost:3000

# Redis (Payload KV — BGG / ListenBrainz route cache)
REDIS_URL=redis://localhost:6379

# Cloudflare R2
CLOUDFLARE_BUCKET=your-bucket
CLOUDFLARE_ENDPOINT=https://your-account.r2.cloudflarestorage.com
CLOUDFLARE_ACCESS_KEY=your-access-key
CLOUDFLARE_SECRET_KEY=your-secret-key
CLOUDFLARE_REGION=auto

# Email
RESEND_API_KEY=your-resend-key

# ListenBrainz now-playing widget (Site Settings → ListenBrainz overrides these)
LISTENBRAINZ_USERNAME=your-listenbrainz-username
# Optional user token: higher rate limits + cover art lookups
LISTENBRAINZ_TOKEN=
# Time zone for the listening page's hour-of-day chart (default America/New_York)
LISTENBRAINZ_TIMEZONE=

# Music Assistant "Webhook events" plugin: the agent's signing secret.
# Point the agent at https://<cms>/api/music-assistant/webhook. Unset = webhooks refused.
# Live state is kept in REDIS_URL; clients read /api/music-assistant/now-playing(/stream).
MUSIC_ASSISTANT_WEBHOOK_SECRET=

# Site settings secrets (AES-256-GCM). Same value on www. 32 bytes as 64 hex chars:
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
SETTINGS_ENCRYPTION_KEY=
# Inbound address for www contact form (see docs on the frontend repo)
CONTACT_EMAIL=you@example.com

# Sentry
SENTRY_ORG=your-org
SENTRY_PROJECT=your-project

# Better Auth
BETTER_AUTH_SECRET=generate-a-long-random-secret
BETTER_AUTH_URL=http://localhost:3000

# Authentik OIDC (optional until the application/provider exists)
# Discovery URL shape:
# https://auth.itsmillertime.dev/application/o/<app-slug>/.well-known/openid-configuration
# Callback URL to register in Authentik (must match BETTER_AUTH_URL):
#   https://cms.itsmillertime.dev/api/auth/oauth2/callback/authentik
# Session cookies use Domain=.itsmillertime.dev so www can reuse the session.
# Frontend (www) login starts via GET /api/frontend-oauth-start?callbackURL=...
# so OAuth state is set on the CMS origin (same as admin), then returns to www.
AUTHENTIK_CLIENT_ID=
AUTHENTIK_CLIENT_SECRET=
AUTHENTIK_DISCOVERY_URL=

# Google Photos import (payload-plugin-google-photos)
# OAuth client from Google Cloud — see plugin docs/setup.md
GOOGLE_PHOTOS_CLIENT_ID=
GOOGLE_PHOTOS_CLIENT_SECRET=
# Optional — defaults to ${NEXT_PUBLIC_SERVER_URL}/api/google-photos/oauth/callback
# GOOGLE_PHOTOS_REDIRECT_URI=
# Optional — 32-byte key as 64 hex or base64; falls back to PAYLOAD_SECRET
# GOOGLE_PHOTOS_ENCRYPTION_KEY=
```

### Installation

```bash
pnpm install
```

### Development

```bash
pnpm dev
```

This starts the Next.js dev server with Turbopack at [http://localhost:3000](http://localhost:3000). The root URL redirects to `/admin`.

If you run into issues with cached state, use:

```bash
pnpm devsafe
```

This clears the `.next` directory before starting.

### Build

```bash
pnpm build
```

### Generate Types

```bash
pnpm generate:types
```

## Docker

A multi-stage `Dockerfile` is included for production deployments:

```bash
docker build -t cms-itsmillertime .
docker run -p 3000:3000 --env-file .env cms-itsmillertime
```

A `docker-compose.yml` is also available for local development with MongoDB (legacy configuration).

## Release Process

This project uses [Changesets](https://github.com/changesets/changesets) for versioning and release management.

1. **Add a changeset** when making changes:

   ```bash
   pnpm changeset
   ```

2. **Develop on `dev`** -- push changes and open a PR to `main`.

3. **Merge to `main`** -- the GitHub Actions [release workflow](.github/workflows/release.yml) runs automatically and creates a "Version Packages" PR via Changesets.

4. **Merge the version PR** -- this bumps versions and updates the changelog.

## Project Structure

```
src/
  access/          # RBAC access control filters
  app/             # Next.js App Router (admin UI, API routes)
  collections/     # Payload collection definitions
  components/      # Custom admin UI components
  fields/          # Reusable field configurations
  endpoints/       # Custom Payload API routes (e.g. contact form)
  globals/         # Payload global definitions
  lib/             # Utility libraries (BGG, Plausible)
  plugins/         # Payload plugin configuration
  types/           # TypeScript type definitions
  utilities/       # Helper functions (SEO generation, text processing)
```

## License

MIT
