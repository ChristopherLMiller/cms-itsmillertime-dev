import {
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';

/**
 * Raw R2 access for the music cache. These objects are not Payload uploads:
 * they live under their own root folder (`music-cache/`) of the same bucket as
 * Media and Gallery, with content-addressed names, so they never collide with
 * collection files and the same artwork is stored once.
 */

export const MUSIC_CACHE_PREFIX = 'music-cache';

let client: S3Client | null = null;

function bucket(): string {
  const name = process.env.CLOUDFLARE_BUCKET;
  if (!name) throw new Error('CLOUDFLARE_BUCKET is not set');
  return name;
}

function s3(): S3Client {
  if (client) return client;
  const endpoint = process.env.CLOUDFLARE_ENDPOINT;
  const accessKeyId = process.env.CLOUDFLARE_ACCESS_KEY;
  const secretAccessKey = process.env.CLOUDFLARE_SECRET_KEY;
  const region = process.env.CLOUDFLARE_REGION;
  if (!endpoint || !accessKeyId || !secretAccessKey || !region) {
    throw new Error('Cloudflare R2 env vars are missing');
  }
  client = new S3Client({ endpoint, region, credentials: { accessKeyId, secretAccessKey } });
  return client;
}

function isNotFound(error: unknown): boolean {
  return (
    error instanceof NotFound ||
    (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) ||
    (error as { name?: string })?.name === 'NoSuchKey'
  );
}

export async function objectExists(key: string): Promise<boolean> {
  try {
    await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return true;
  } catch (error) {
    if (isNotFound(error)) return false;
    throw error;
  }
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
      // Content-addressed: the bytes behind a key never change.
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );
}

/** The object's bytes and type, or null when it does not exist. */
export async function getObject(
  key: string,
): Promise<{ body: Uint8Array; contentType: string | undefined } | null> {
  try {
    const obj = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
    if (!obj.Body) return null;
    return { body: await obj.Body.transformToByteArray(), contentType: obj.ContentType };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}
