# cms-itsmillertime-dev

## 3.43.0

### Minor Changes

- `/` now redirects (temporarily) to the public site instead of `/admin`
- Login page: ItsMillerTime logo, name, colors and a short description, plus a link back to the public site, on both the Authentik and local login views
- Admin metadata: titles end in "ItsMillerTime CMS", with our own favicon and share image. Payload's "Payload App" defaults and a `localhost:3000` share image URL were being served in production

## 3.42.2

### Patch Changes

- Limit the public contact form and gallery product request endpoints to 30 submissions an hour per address, counted in Redis. If Redis is unavailable, submissions still go through
- Send security headers on every response: HSTS, `nosniff`, a referrer policy, and no framing by other sites

## 3.42.1

### Patch Changes

- Tighten API read access so it matches what the site shows: published posts, pages and projects, and started models. Admins and MCP API keys keep full access
- Users can read their own account; account, session, garden and search index collections are otherwise admin-only
- Enforce a page's `visibility` and `permittedRoles` settings in the API
- `RBAC` denies access when one of its filters throws

## 3.42.0

### Minor Changes

- New `POST /api/music-assistant/webhook`: a receiver for the Music Assistant [Webhook events](https://github.com/ChristopherLMiller/ma-webhook-events) plugin. Requests must be signed with `MUSIC_ASSISTANT_WEBHOOK_SECRET` (the agent's signing secret); unknown events are acknowledged and ignored, so more handlers can be added per event
- The receiver keeps each player's now playing in Redis (`track_changed`, `playback_state_changed`, `seek`, `queue_ended`, `power_changed`), deduplicating events on `id`
- New `GET /api/music-assistant/now-playing` (JSON snapshot) and `GET /api/music-assistant/now-playing/stream` (Server-Sent Events: the snapshot on connect and after every change, through Redis pub/sub so it works across containers)
- Embedded artwork from local files (`track.image_data`) is stored once per image in R2 under `music-cache/artwork/<sha256>.<ext>` and served publicly at `GET /api/music-assistant/artwork/:file` (cached as immutable). It is not a Media document. LAN-only `/imageproxy/` URLs are never passed to clients
- Adds `ioredis` as a direct dependency (already used by the Redis KV adapter). The ListenBrainz endpoints are unchanged

## 3.41.2

### Patch Changes

- Now playing: cache for 4s instead of 30s, so the site's live poller (every 5s while something is playing, 15s otherwise) picks up track changes within seconds. The site polls once for all visitors, so ListenBrainz traffic stays low

## 3.41.1

### Patch Changes

- Restore the Sentry `AdminErrorBoundary` entry in the admin import map. 3.41.0 regenerated the map outside production, where the Sentry plugin is disabled, so the entry was dropped and production logged "PayloadComponent not found in importMap"

## 3.41.0

### Minor Changes

- New public endpoints for the site's listening page: `GET /api/listenbrainz/recent?count=` (recent listens with album art, all-time listen count and first-listen date; cached 60s) and `GET /api/listenbrainz/stats?range=this_week|this_month|this_year|all_time` (top artists, albums and tracks with art, listening activity, an hour-of-week grid in `LISTENBRAINZ_TIMEZONE` (default America/New_York), and listen counts for the range and the period before; cached 1h). Ranges ListenBrainz hasn't calculated yet come back with null lists
- New **Listening** admin view (`/admin/listening`, under Pages next to Board Games): total listens at the top, stats with a range switcher, and the last 50 plays
- Artist photos (Deezer) and album covers (Deezer, then iTunes, then Cover Art Archive) are cached per item in Redis
- The ListenBrainz endpoints now share their config, CORS, caching and image helpers (`src/lib/listenbrainz/api.ts`, `images.ts`)

## 3.40.0

### Minor Changes

- Now playing: album art comes from Deezer, then iTunes, matched on the scrobbled artist and album or track, and is cached per track in Redis (30 days, or 1 day when nothing was found). ListenBrainz's MusicBrainz mapping (Cover Art Archive) is now only the fallback, because it often picked the wrong release
- Now playing: a track without a MusicBrainz recording links to a MusicBrainz search for it instead of the ListenBrainz profile

## 3.39.1

### Patch Changes

- Pin Node 26.15.0 in `.nvmrc`. Coolify builds with Railpack, which ignores the Dockerfile and was falling back to its LTS default (24.22.3)

## 3.39.0

### Minor Changes

- Security: run on Node 26.15.0 (Active LTS) instead of `node:22.12.0-alpine`, which was missing many security releases. Payload 3.94+ needs Node 22.23.5 / 26.13.1 or newer
- Update Payload to 3.96.0 (includes a dependency security fix) and better-auth to 1.7.30, plus in-range updates for the rest
- Security overrides: DOMPurify 3.5.1 (was pinned to the vulnerable 3.4.17), happy-dom 21.0.4 for `@lexical/headless`, and `@payloadcms/plugin-sentry` now uses the app's `@sentry/nextjs` 10.78.0 instead of bundling v9 with outdated OpenTelemetry packages
- Remaining audit findings (zod 3 in `@payloadcms/plugin-mcp`, build/dev-only esbuild, glob and minimatch) need upstream releases

## 3.38.0

### Minor Changes

- Replace Last.fm with ListenBrainz for the now-playing widget. Last.fm moved its read API behind a Pro subscription (December 2026), so `GET /api/lastfm/now-playing` is removed and `GET /api/listenbrainz/now-playing` takes its place with the same response shape. Cover art comes from the Cover Art Archive
- The username and optional user token are read from Site Settings → ListenBrainz, falling back to `LISTENBRAINZ_USERNAME` / `LISTENBRAINZ_TOKEN`. The token is encrypted at rest and enables cover art lookups for listens with no MusicBrainz release
- On an upstream error the endpoint now serves a cached result for at most 10 minutes, then returns 502, instead of serving the last cached track indefinitely
- Migration `20261211_listenbrainz_replaces_lastfm`: adds `site_settings.listenbrainz_username` / `listenbrainz_token` and drops `lastfm_username` / `lastfm_api_key`. Destructive; the Last.fm values are not recoverable on `down`

## 3.37.0

### Minor Changes

- Update `payload-plugin-webhooks` to 1.3.1. Outbound webhook endpoints, deliveries and the Event Stream global are now admin-only, and admins can set a different "Run as" user on an endpoint
- Migration `20261113_webhooks_outbound`: creates the `webhook_endpoints` / `webhook_deliveries` tables, their lock rels columns and the `deliverWebhook` job task slug. Idempotent
- Fix "Send test" on a webhook endpoint returning 400 ("The following field is invalid: Endpoint") on Postgres (plugin 1.3.1)

## 3.36.0

### Minor Changes

- Models list: the name column shows the featured image thumbnail beside the model name, and a new "Time Tracked" column shows the stored total as `49h 23m 12s`. Default columns are now name, slug, time tracked, status
- Media picker performance: Pixel Ultra HDR / Motion Photo uploads stored their embedded images in `exif.mpf.Images[].base64` (5–10 MB per record), so 50 Media rows were ~126 MB. The EXIF sanitizer now drops `base64` keys and any string over 16 KB, and the Media list and upload picker only load visible columns
- Migration `20261113_strip_exif_blobs`: strips existing EXIF blobs (`mpf.Images[].base64`, `Thumbnail`, `exif.MakerNote`) from `media` and `gallery_images`; tag values are kept. Not reversible (the stripped data isn't used)

## 3.35.1

### Patch Changes

- Models sidebar: Related Articles and Related Models now sit together under one "Related Resources" section. Display-only; stored data paths are unchanged, so no migration

## 3.35.0

### Minor Changes

- Remove the Clockify integration: `/api/clockify/*` endpoints, the Clockify API client, the `clockify_project` field and project picker, the `/api/model-time/clockify-import` and `/api/model-time/clockify-unlink` endpoints, and the sidebar Clockify migration panel
- Migration `20261113_remove_clockify`: renames time entry source `clockify-import` to `imported` (carried-over totals are kept), drops `model_time_entries.clockify_project_id`, its one-import-per-model index, and `models.clockify_project`. Destructive; Clockify project ids are not recoverable on `down`
- Model timer rules: starting a timer on a `NOT_STARTED` model moves it to `IN_PROGRESS`; `COMPLETED` models reject timer starts (409) and hide the Start button; saving a model as `COMPLETED` stops any timer running on it
- Remove the Time Entries list from the model edit page ("View all entries" in the sidebar remains)
- Hide the "Publish announce" group in the sidebar on Posts, Albums and Models (values are still kept and used by the Announce button)

## 3.34.0

### Minor Changes

- Built-in model time tracking to replace Clockify: new `model-time-entries` collection (model, start/stop, server-computed duration, source, note) with a per-model total stored on `models.timeTracking.totalSeconds`, re-summed by hooks on every entry change
- Models sidebar time tracker (live total, start/stop, link to entries), a join list of recent entries, and a Clockify migration panel that imports a project's total as a single `clockify-import` entry and only allows unlinking Clockify once that import exists
- New admin-only endpoints under `/api/model-time` (timer status, start, stop, clockify-import, clockify-unlink), documented in the OpenAPI spec. The existing `/api/clockify` endpoints stay until www is switched over
- Migration `20261112_model_time_entries`: additive; enforces one running timer and one Clockify import per model with partial unique indexes

## 3.33.0

### Minor Changes

- Security dependency update clearing all critical `pnpm audit` advisories (154 → 19 remaining, none critical)
- Upgrade Payload to 3.93.0, Next.js to 16.4.6, Better Auth to 1.7.22, and `@delmaredigital/payload-better-auth` to 0.14.2
- Migration `20261112_better_auth_1_7_3_issuer_cleanup`: drop the unique `(issuer, account_id)` index and the `NOT NULL` on `accounts.issuer`, which Better Auth 1.7.3+ no longer writes (without it, sign-ups and Authentik account links fail). Non-destructive; the column is kept

### Patch Changes

- Bump `@sentry/nextjs` to 10.78.0 (tunnel route middleware bypass)
- Bump sharp, zod, react/react-dom 19.3.1, sanitize-html, fast-xml-parser, resend, the AWS S3 client, react-email, and dev tooling
- Override `@modelcontextprotocol/sdk` to 1.32.2 (plugin-mcp pins 1.30.0), monaco-editor's dompurify to 3.4.17, and react-email preview-server's `next` to 16.4.6
- Move the `@better-auth/utils` override from 0.4.2 to 0.5.1 (required by better-call 1.4.5)
- Pin `typescript` 5.9.3 as a devDependency; it was previously an implicit peer install and would otherwise resolve to TS 6
- Copy Medusa upload bytes into an ArrayBuffer-backed view before building the Blob (strict lib typings)

## 3.32.1

### Patch Changes

- Start www Authentik login with Better Auth social sign-in

## 3.32.0

### Minor Changes

- Raise the multipart request cap to 5GB so large uploads still work under Payload 3.90
- Queue EXIF generation through `jobs.queue()` instead of payload-jobs CRUD

### Patch Changes

- Upgrade Payload to 3.90.1 for the security release
- Restore admin job reads after Payload 3.89 access defaults
- Additive `_objectkey` migration for media, gallery-images, and gallery-masters
- Bump `payload-plugin-google-photos` to 1.0.6

## 3.31.0

### Minor Changes

- Add Google Photos import via `payload-plugin-google-photos`
- Document webhook SSE stream, API key auth, and Google Photos env vars in README

### Patch Changes

- Use default webhook stream auth (`req.payload.auth`) instead of a custom `apikeys` lookup
- Disable Better Auth API key rate limiting to avoid `incrementOne` contention under concurrent `x-api-key` traffic
- Fix gardens sidebar icon slug (`gardens`, not `gardenss`)

## 3.30.0

### Minor Changes

- Add first-publish social announce with a Social Destinations global and announce drawer
- Support posting to Discord, Slack, Reddit, X, Bluesky, Mastodon, Facebook, Instagram, LinkedIn, Threads, Telegram, Tumblr, Pinterest, and custom webhooks
- Additive migration for announce tracking on articles, models, and public gallery albums

## 3.24.1

### Patch Changes

- Build Authentik `redirect_uri` from the browser host so www login returns to www instead of cms

## 3.24.0

### Minor Changes

- Add Cloudflare CDN share URLs to media and gallery-image editors

## 3.23.0

### Minor Changes

- Add Authentik OIDC login via Better Auth (genericOAuth), with local email/password as break-glass
- Remove GitHub and Discord social providers
- Auto-provision users on first Authentik login as role `user`
- Disable public email signup

## 3.18.0

### Minor Changes

- Add gallery image tracking endpoint for anonymous lightbox engagement updates
- Show deployed CMS version in the admin sidebar

## 3.10.0

### Minor Changes

- ae7d319: Add Projects collection for portfolio management
  - New Projects collection with status tracking, categories, and technologies
  - Project links support (GitHub, Live Site, NPM, Documentation, Custom)
  - Gallery/screenshots support for project images
  - Related resources linking (posts and other projects)
  - BGG (Board Game Geek) integration with user profile field and collection API
  - Analytics dashboard with Plausible integration
  - Navigation API routes with pinning and reordering
  - EXIF display and Blurhash field components
  - Shared image upload configuration and hooks

## 3.7.0

### Minor Changes

- e499b47: Add analytics dashboard with Plausible integration for viewing site statistics and recent content

### Patch Changes

- ce49a4b: Fix Sentry package version mismatch by downgrading @sentry/nextjs to 8.55.0
- Bug fixes and improvements to EXIF handling and type safety

## 3.6.1

### Patch Changes

- a72a794: Improve EXIF generation job queue and error handling
  - Add type safety improvements to model operations
  - Enhance lexicalToText utility with better error handling and null safety
  - Work on job queue functionality for EXIF generation

- 6cdfd04: Remove serverURL for now, fixes the redirect loop
- 6cdfd04: Remove PG from the config
