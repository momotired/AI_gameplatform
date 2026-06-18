import { LocalStorageService } from "@/lib/storage/local-storage";

export type { PutObjectInput, StorageService, StoredObject } from "@/lib/storage/types";
export { LocalStorageService } from "@/lib/storage/local-storage";

export const storageService = new LocalStorageService();
