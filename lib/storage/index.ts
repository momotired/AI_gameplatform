import { LocalObjectStorageService } from "@/lib/storage/local-storage";
import { S3CompatibleStorageService } from "@/lib/storage/s3-storage";

export type { PutObjectInput, StorageService, StoredObject } from "@/lib/storage/types";
export { LocalObjectStorageService, LocalStorageService } from "@/lib/storage/local-storage";
export { S3CompatibleStorageService } from "@/lib/storage/s3-storage";

function createStorageService() {
  const provider = process.env.STORAGE_PROVIDER ?? "minio";
  if (provider === "local") {
    return new LocalObjectStorageService();
  }
  if (provider === "s3" || provider === "minio" || provider === "oss") {
    return new S3CompatibleStorageService();
  }
  throw new Error(`Unsupported STORAGE_PROVIDER "${provider}". Use "s3", "minio", "oss", or "local".`);
}

export const storageService = createStorageService();
