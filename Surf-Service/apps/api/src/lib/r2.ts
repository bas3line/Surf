import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env";

// R2 client singleton
let r2Client: S3Client | null = null;

export function getR2Client(): S3Client | null {
  if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) {
    console.warn("[R2] Missing R2 configuration, storage disabled");
    return null;
  }

  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    });
  }

  return r2Client;
}

export interface UploadResult {
  key: string;
  url: string;
  size: number;
}

/**
 * Upload a file to R2
 */
export async function uploadToR2(
  key: string,
  body: Buffer | Uint8Array | Blob,
  contentType: string,
  metadata?: Record<string, string>
): Promise<UploadResult | null> {
  const client = getR2Client();
  if (!client) {
    return null;
  }

  const bucketName = env.R2_BUCKET_NAME;

  // Convert Blob to Buffer if needed
  let buffer: Buffer;
  if (body instanceof Blob) {
    const arrayBuffer = await body.arrayBuffer();
    buffer = Buffer.from(arrayBuffer);
  } else if (body instanceof Uint8Array) {
    buffer = Buffer.from(body);
  } else {
    buffer = body;
  }

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: buffer,
    ContentType: contentType,
    Metadata: metadata,
  });

  await client.send(command);

  const url = env.R2_PUBLIC_URL
    ? `${env.R2_PUBLIC_URL}/${key}`
    : `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucketName}/${key}`;

  return {
    key,
    url,
    size: buffer.length,
  };
}

/**
 * Generate a presigned URL for uploading directly from the client
 */
export async function getPresignedUploadUrl(
  key: string,
  contentType: string,
  expiresIn: number = 3600
): Promise<string | null> {
  const client = getR2Client();
  if (!client) {
    return null;
  }

  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: key,
    ContentType: contentType,
  });

  return getSignedUrl(client, command, { expiresIn });
}

/**
 * Generate a presigned URL for downloading a file
 */
export async function getPresignedDownloadUrl(
  key: string,
  expiresIn: number = 3600
): Promise<string | null> {
  const client = getR2Client();
  if (!client) {
    return null;
  }

  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: key,
  });

  return getSignedUrl(client, command, { expiresIn });
}

/**
 * Delete a file from R2
 */
export async function deleteFromR2(key: string): Promise<boolean> {
  const client = getR2Client();
  if (!client) {
    return false;
  }

  const command = new DeleteObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: key,
  });

  try {
    await client.send(command);
    return true;
  } catch (error) {
    console.error("[R2] Failed to delete file:", error);
    return false;
  }
}

/**
 * Check if a file exists in R2
 */
export async function fileExistsInR2(key: string): Promise<boolean> {
  const client = getR2Client();
  if (!client) {
    return false;
  }

  const command = new HeadObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: key,
  });

  try {
    await client.send(command);
    return true;
  } catch {
    return false;
  }
}

/**
 * Generate a unique key for a recording file
 */
export function generateRecordingKey(callId: string, format: string = "webm"): string {
  const timestamp = Date.now();
  const randomId = Math.random().toString(36).substring(2, 8);
  return `recordings/${callId}/${timestamp}-${randomId}.${format}`;
}
