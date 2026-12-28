import { DocumentStorage } from './document-storage';
import { LocalDocumentStorage } from './local-document-storage';
import { S3DocumentStorage } from './s3-document-storage';

/**
 * Chooses the storage from the environment: with S3_BUCKET set, documents go to the bucket
 * (S3_ENDPOINT is needed for R2 / Supabase); otherwise they stay on the local disk.
 */
export function createDocumentStorage(uploadDir: string): DocumentStorage {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) return new LocalDocumentStorage(uploadDir);
  const {
    S3_ACCESS_KEY_ID: accessKeyId,
    S3_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;
  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      'S3_BUCKET is set but S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY are missing.',
    );
  }
  return new S3DocumentStorage(bucket, {
    endpoint: process.env.S3_ENDPOINT || undefined,
    region: process.env.S3_REGION ?? 'auto',
    accessKeyId,
    secretAccessKey,
  });
}
