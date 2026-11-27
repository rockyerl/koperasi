import { randomUUID } from "crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { cleanEnv } from "./env";
import { isSafeDocumentExtension, isStoredObjectKey } from "./utils";

const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB (matches Mobile PWA spec)

const globalForS3 = globalThis as unknown as {
  sikoS3Client: S3Client | undefined;
};

export function isObjectStorageConfigured(): boolean {
  const endpoint = cleanEnv(process.env.AWS_ENDPOINT_URL_S3);
  const accessKeyId = cleanEnv(process.env.AWS_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnv(process.env.AWS_SECRET_ACCESS_KEY);
  return Boolean(endpoint && accessKeyId && secretAccessKey);
}

function getS3Client(): S3Client {
  if (!globalForS3.sikoS3Client) {
    const endpoint = cleanEnv(process.env.AWS_ENDPOINT_URL_S3);
    const accessKeyId = cleanEnv(process.env.AWS_ACCESS_KEY_ID);
    const secretAccessKey = cleanEnv(process.env.AWS_SECRET_ACCESS_KEY);
    const region = cleanEnv(process.env.AWS_REGION) || "ap-southeast-1";

    globalForS3.sikoS3Client = new S3Client({
      forcePathStyle: true,
      region,
      ...(endpoint ? { endpoint } : {}),
      ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
    });
  }
  return globalForS3.sikoS3Client;
}

export function sanitizeStorageFileName(rawName: string): string {
  const base = rawName.trim().split(/[/\\]/).pop() || "dokumen.pdf";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}

export interface UploadedObjectInfo {
  key: string;
  fileName: string;
  sizeBytes: number;
  contentType: string;
}

/**
 * Uploads a validated binary File to Neon Object Storage (private S3-compatible bucket).
 * Time Complexity: O(B) network transfer where B = file byte length (<= 5MB).
 */
export async function uploadKspObject(params: {
  folder: "loan-proofs" | "withdrawal-proofs" | "loan-docs" | "savings-proofs" | "member-docs";
  file: File;
  allowedExtensions: string[];
  maxBytes?: number;
  ownerPrefix?: string;
}): Promise<UploadedObjectInfo> {
  const maxBytes = params.maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  const cleanName = sanitizeStorageFileName(params.file.name);

  if (!isSafeDocumentExtension(cleanName, params.allowedExtensions)) {
    throw new Error(
      `Ekstensi berkas tidak diizinkan. Gunakan format: ${params.allowedExtensions.join(", ")}`
    );
  }
  if (params.file.size <= 0) {
    throw new Error("Berkas yang diunggah kosong.");
  }
  if (params.file.size > maxBytes) {
    throw new Error(
      `Ukuran berkas melebihi batas maksimal ${Math.round(maxBytes / (1024 * 1024))} MB.`
    );
  }
  if (!isObjectStorageConfigured()) {
    throw new Error("Konfigurasi Neon Object Storage (AWS_ENDPOINT_URL_S3) belum tersedia.");
  }

  const periodMonth = new Date().toISOString().slice(0, 7);
  const safeOwner = params.ownerPrefix
    ? `${params.ownerPrefix.replace(/[^a-zA-Z0-9_-]/g, "")}/`
    : "";
  const key = `siko/${params.folder}/${safeOwner}${periodMonth}/${randomUUID().slice(0, 8)}-${cleanName}`;
  const contentType = params.file.type || "application/octet-stream";
  const bytes = new Uint8Array(await params.file.arrayBuffer());
  const bucket = cleanEnv(process.env.S3_BUCKET_NAME) || "assets";

  await getS3Client().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: bytes,
      ContentType: contentType,
    })
  );

  return {
    key,
    fileName: cleanName,
    sizeBytes: params.file.size,
    contentType,
  };
}

/**
 * Generates a short-lived SigV4 presigned GET URL for private KSP documents (UU PDP compliant).
 * Time Complexity: O(1) local cryptographic signing (zero network roundtrip).
 */
export async function getKspObjectPresignedUrl(
  key: string,
  expiresInSeconds = 900
): Promise<string> {
  if (!isStoredObjectKey(key)) {
    throw new Error("Kunci objek dokumen tidak valid.");
  }
  if (!isObjectStorageConfigured()) {
    throw new Error("Neon Object Storage belum terkonfigurasi.");
  }

  const bucket = cleanEnv(process.env.S3_BUCKET_NAME) || "assets";
  const boundedExpiry = Math.max(60, Math.min(3600, Math.round(expiresInSeconds)));
  return getSignedUrl(
    getS3Client(),
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
    { expiresIn: boundedExpiry }
  );
}
