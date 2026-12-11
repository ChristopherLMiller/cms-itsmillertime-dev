import * as migration_20260612_072836_better_auth_1_6 from './20260612_072836_better_auth_1_6';
import * as migration_20260727_article_relations from './20260727_article_relations';
import * as migration_20260727_article_relations_repair from './20260727_article_relations_repair';
import * as migration_20260727_twofactor_lockout from './20260727_twofactor_lockout';
import * as migration_20260731_models_related_posts_join from './20260731_models_related_posts_join';
import * as migration_20260731_restore_models_related_posts from './20260731_restore_models_related_posts';
import * as migration_20260805_gallery_albums_default_sort from './20260805_gallery_albums_default_sort';
import * as migration_20260805_upload_collection_prefixes from './20260805_upload_collection_prefixes';
import * as migration_20260817_gallery_masters from './20260817_gallery_masters';
import * as migration_20260818_210234_galleryProductRequests from './20260818_210234_galleryProductRequests';
import * as migration_20260830_102053_site_settings from './20260830_102053_site_settings';
import * as migration_20260901_account_link_user_fields from './20260901_account_link_user_fields';
import * as migration_20260902_better_auth_1_7 from './20260902_better_auth_1_7';
import * as migration_20260918_publish_announce_social from './20260918_publish_announce_social';
import * as migration_20260919_google_photos_plugin from './20260919_google_photos_plugin';
import * as migration_20260919_payload_3_90_upload_object_key from './20260919_payload_3_90_upload_object_key';
import * as migration_20261112_better_auth_1_7_3_issuer_cleanup from './20261112_better_auth_1_7_3_issuer_cleanup';
import * as migration_20261112_model_time_entries from './20261112_model_time_entries';
import * as migration_20261113_remove_clockify from './20261113_remove_clockify';
import * as migration_20261113_strip_exif_blobs from './20261113_strip_exif_blobs';
import * as migration_20261113_webhooks_outbound from './20261113_webhooks_outbound';
import * as migration_20261211_listenbrainz_replaces_lastfm from './20261211_listenbrainz_replaces_lastfm';

export const migrations = [
  {
    up: migration_20260612_072836_better_auth_1_6.up,
    down: migration_20260612_072836_better_auth_1_6.down,
    name: '20260612_072836_better_auth_1_6',
  },
  {
    up: migration_20260727_article_relations.up,
    down: migration_20260727_article_relations.down,
    name: '20260727_article_relations',
  },
  {
    up: migration_20260727_article_relations_repair.up,
    down: migration_20260727_article_relations_repair.down,
    name: '20260727_article_relations_repair',
  },
  {
    up: migration_20260727_twofactor_lockout.up,
    down: migration_20260727_twofactor_lockout.down,
    name: '20260727_twofactor_lockout',
  },
  {
    up: migration_20260731_models_related_posts_join.up,
    down: migration_20260731_models_related_posts_join.down,
    name: '20260731_models_related_posts_join',
  },
  {
    up: migration_20260731_restore_models_related_posts.up,
    down: migration_20260731_restore_models_related_posts.down,
    name: '20260731_restore_models_related_posts',
  },
  {
    up: migration_20260805_gallery_albums_default_sort.up,
    down: migration_20260805_gallery_albums_default_sort.down,
    name: '20260805_gallery_albums_default_sort',
  },
  {
    up: migration_20260805_upload_collection_prefixes.up,
    down: migration_20260805_upload_collection_prefixes.down,
    name: '20260805_upload_collection_prefixes',
  },
  {
    up: migration_20260817_gallery_masters.up,
    down: migration_20260817_gallery_masters.down,
    name: '20260817_gallery_masters',
  },
  {
    up: migration_20260818_210234_galleryProductRequests.up,
    down: migration_20260818_210234_galleryProductRequests.down,
    name: '20260818_210234_galleryProductRequests',
  },
  {
    up: migration_20260830_102053_site_settings.up,
    down: migration_20260830_102053_site_settings.down,
    name: '20260830_102053_site_settings',
  },
  {
    up: migration_20260901_account_link_user_fields.up,
    down: migration_20260901_account_link_user_fields.down,
    name: '20260901_account_link_user_fields',
  },
  {
    up: migration_20260902_better_auth_1_7.up,
    down: migration_20260902_better_auth_1_7.down,
    name: '20260902_better_auth_1_7',
  },
  {
    up: migration_20260918_publish_announce_social.up,
    down: migration_20260918_publish_announce_social.down,
    name: '20260918_publish_announce_social',
  },
  {
    up: migration_20260919_google_photos_plugin.up,
    down: migration_20260919_google_photos_plugin.down,
    name: '20260919_google_photos_plugin',
  },
  {
    up: migration_20260919_payload_3_90_upload_object_key.up,
    down: migration_20260919_payload_3_90_upload_object_key.down,
    name: '20260919_payload_3_90_upload_object_key',
  },
  {
    up: migration_20261112_better_auth_1_7_3_issuer_cleanup.up,
    down: migration_20261112_better_auth_1_7_3_issuer_cleanup.down,
    name: '20261112_better_auth_1_7_3_issuer_cleanup',
  },
  {
    up: migration_20261112_model_time_entries.up,
    down: migration_20261112_model_time_entries.down,
    name: '20261112_model_time_entries',
  },
  {
    up: migration_20261113_remove_clockify.up,
    down: migration_20261113_remove_clockify.down,
    name: '20261113_remove_clockify',
  },
  {
    up: migration_20261113_strip_exif_blobs.up,
    down: migration_20261113_strip_exif_blobs.down,
    name: '20261113_strip_exif_blobs',
  },
  {
    up: migration_20261113_webhooks_outbound.up,
    down: migration_20261113_webhooks_outbound.down,
    name: '20261113_webhooks_outbound',
  },
  {
    up: migration_20261211_listenbrainz_replaces_lastfm.up,
    down: migration_20261211_listenbrainz_replaces_lastfm.down,
    name: '20261211_listenbrainz_replaces_lastfm',
  },
];
