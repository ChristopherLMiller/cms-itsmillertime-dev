import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/**
 * Replace the Last.fm site settings with ListenBrainz.
 *
 * Last.fm moved its read API behind a Pro subscription (Dec 2026), so the
 * now-playing widget reads from ListenBrainz instead.
 *
 * - site_settings.lastfm_username / lastfm_api_key: dropped.
 * - site_settings.listenbrainz_username / listenbrainz_token: added.
 *
 * Guarded so a re-run is a no-op.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "listenbrainz_username" varchar;
    ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "listenbrainz_token" varchar;
    ALTER TABLE "site_settings" DROP COLUMN IF EXISTS "lastfm_username";
    ALTER TABLE "site_settings" DROP COLUMN IF EXISTS "lastfm_api_key";
  `);
}

/** Restores the schema shape only; the dropped Last.fm values are not recoverable. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "lastfm_username" varchar;
    ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "lastfm_api_key" varchar;
    ALTER TABLE "site_settings" DROP COLUMN IF EXISTS "listenbrainz_username";
    ALTER TABLE "site_settings" DROP COLUMN IF EXISTS "listenbrainz_token";
  `);
}
