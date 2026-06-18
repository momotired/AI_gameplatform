import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PutObjectInput, StorageService, StoredObject } from "@/lib/storage/types";

export class LocalStorageService implements StorageService {
  constructor(
    private readonly rootDir = path.join(process.cwd(), "public", "storage"),
    private readonly publicBasePath = "/storage",
  ) {}

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    const normalizedKey = this.normalizeKey(input.key);
    const filePath = path.join(this.rootDir, normalizedKey);

    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, input.content);

    return {
      path: filePath,
      url: this.getPublicUrl(normalizedKey),
    };
  }

  getPublicUrl(key: string) {
    return `${this.publicBasePath}/${this.normalizeKey(key)}`;
  }

  private normalizeKey(key: string) {
    return key
      .replace(/^\/+/, "")
      .split("/")
      .filter((part) => part && part !== "." && part !== "..")
      .join("/");
  }
}
