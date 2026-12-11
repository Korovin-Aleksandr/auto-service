import 'server-only';

import {
  CreateBucketCommand, DeleteObjectsCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client,
} from '@aws-sdk/client-s3';

type S3Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
};

function readConfig(): S3Config {
  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_ENDPOINT || !S3_REGION || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
    throw new Error('S3 не настроен. Заполните S3_* переменные по .env.example.');
  }
  return {
    endpoint: S3_ENDPOINT,
    region: S3_REGION,
    bucket: S3_BUCKET,
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
  };
}

type S3Global = typeof globalThis & {
  s3Client?: { client: S3Client; bucket: string };
  s3BucketReady?: Promise<void>;
};

const globalForS3 = globalThis as S3Global;

function getS3() {
  if (!globalForS3.s3Client) {
    const config = readConfig();
    globalForS3.s3Client = {
      client: new S3Client({
        endpoint: config.endpoint,
        region: config.region,
        forcePathStyle: config.forcePathStyle,
        credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      }),
      bucket: config.bucket,
    };
  }
  return globalForS3.s3Client;
}

function isBucketMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; Code?: unknown; $metadata?: { httpStatusCode?: unknown } };
  return candidate.$metadata?.httpStatusCode === 404
    || candidate.name === 'NotFound'
    || candidate.name === 'NoSuchBucket'
    || candidate.Code === 'NoSuchBucket';
}

function isBucketAlreadyExistsError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; Code?: unknown; $metadata?: { httpStatusCode?: unknown } };
  return candidate.$metadata?.httpStatusCode === 409
    || candidate.name === 'BucketAlreadyOwnedByYou'
    || candidate.name === 'BucketAlreadyExists'
    || candidate.Code === 'BucketAlreadyOwnedByYou';
}

/** Ленивое создание приватного бакета для локальной разработки; в production бакет создаётся заранее. */
function ensureBucket() {
  if (!globalForS3.s3BucketReady) {
    globalForS3.s3BucketReady = (async () => {
      const { client, bucket } = getS3();
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
      } catch (error) {
        if (!isBucketMissingError(error)) throw error;
        try {
          await client.send(new CreateBucketCommand({ Bucket: bucket }));
        } catch (createError) {
          if (!isBucketAlreadyExistsError(createError)) throw createError;
        }
      }
    })().catch((error) => {
      globalForS3.s3BucketReady = undefined;
      throw error;
    });
  }
  return globalForS3.s3BucketReady;
}

export async function putObject(storageKey: string, body: Buffer, contentType: string) {
  const { client, bucket } = getS3();
  await ensureBucket();
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: storageKey, Body: body, ContentType: contentType }));
}

export async function deleteObjects(storageKeys: string[]) {
  if (!storageKeys.length) return;
  const { client, bucket } = getS3();
  await client.send(new DeleteObjectsCommand({
    Bucket: bucket,
    Delete: { Objects: storageKeys.map((Key) => ({ Key })), Quiet: true },
  }));
}

export async function getObject(storageKey: string) {
  const { client, bucket } = getS3();
  const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: storageKey }));
  if (!response.Body) throw new Error('Empty S3 object');
  return {
    body: response.Body.transformToWebStream(),
    contentType: response.ContentType ?? 'application/octet-stream',
    contentLength: response.ContentLength,
  };
}
