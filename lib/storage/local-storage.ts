import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PutObjectInput, StorageService, StoredObject } from "@/lib/storage/types";

export class LocalObjectStorageService implements StorageService {
  constructor(
    private readonly rootDir = path.resolve(process.cwd(), process.env.STORAGE_LOCAL_ROOT ?? "public/storage"),
    private readonly publicBasePath = process.env.STORAGE_PUBLIC_BASE_URL ?? "/storage",
  ) {}

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    const normalizedKey = this.normalizeKey(input.key);
    const filePath = this.getFilePath(normalizedKey);

    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, input.content);

    return {
      key: normalizedKey,
      provider: this.getProvider(),
      path: filePath,
      url: this.getPublicUrl(normalizedKey),
    };
  }

  async getObject(key: string) {
    return readFile(this.getFilePath(this.normalizeKey(key)));
  }

  async deleteObject(key: string) {
    await rm(this.getFilePath(this.normalizeKey(key)), { force: true });
  }

  async deletePrefix(prefix: string) {
    await rm(this.getFilePath(this.normalizeKey(prefix)), { recursive: true, force: true });
  }

  getPublicUrl(key: string) {
    return `${this.publicBasePath.replace(/\/$/, "")}/${this.normalizeKey(key)}`;
  }

  getProvider() {
    return "local";
  }

  private getFilePath(key: string) {
    const filePath = path.join(this.rootDir, key);
    if (!filePath.startsWith(this.rootDir)) {
      throw new Error(`Unsafe storage key: ${key}`);
    }
    return filePath;
  }

  private normalizeKey(key: string) {
    return key
      .replace(/^\/+/, "")
      .split("/")
      .filter((part) => part && part !== "." && part !== "..")
      .join("/");
  }
}

export { LocalObjectStorageService as LocalStorageService };
