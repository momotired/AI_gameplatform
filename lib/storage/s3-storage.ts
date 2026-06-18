import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { PutObjectInput, StorageService, StoredObject } from "@/lib/storage/types";

export class S3CompatibleStorageService implements StorageService {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl: string;
  private readonly provider: string;

  constructor() {
    this.bucket = process.env.STORAGE_BUCKET ?? "gameforge";
    this.publicBaseUrl = process.env.STORAGE_PUBLIC_BASE_URL ?? `http://localhost:9000/${this.bucket}`;
    this.provider = process.env.STORAGE_PROVIDER ?? "minio";
    this.client = new S3Client({
      region: process.env.STORAGE_REGION ?? "us-east-1",
      endpoint: process.env.STORAGE_ENDPOINT ?? "http://localhost:9000",
      forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE !== "false",
      credentials: {
        accessKeyId: process.env.STORAGE_ACCESS_KEY_ID ?? "minioadmin",
        secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY ?? "minioadmin",
      },
    });
  }

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    const key = normalizeKey(input.key);
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: input.content,
      ContentType: input.contentType,
    }));

    return {
      key,
      provider: this.getProvider(),
      url: this.getPublicUrl(key),
    };
  }

  async getObject(key: string) {
    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.bucket,
      Key: normalizeKey(key),
    }));

    if (!response.Body) {
      return Buffer.from("");
    }

    return Buffer.from(await response.Body.transformToByteArray());
  }

  async deleteObject(key: string) {
    await this.client.send(new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: normalizeKey(key),
    }));
  }

  async deletePrefix(prefix: string) {
    const normalizedPrefix = normalizeKey(prefix);
    let continuationToken: string | undefined;

    do {
      const listed = await this.client.send(new ListObjectsV2Command({
        Bucket: this.bucket,
        Prefix: normalizedPrefix ? `${normalizedPrefix.replace(/\/$/, "")}/` : "",
        ContinuationToken: continuationToken,
      }));

      const objects = listed.Contents?.map((object) => ({ Key: object.Key })).filter((object) => object.Key) ?? [];
      if (objects.length > 0) {
        await this.client.send(new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: objects },
        }));
      }

      continuationToken = listed.NextContinuationToken;
    } while (continuationToken);
  }

  getPublicUrl(key: string) {
    return `${this.publicBaseUrl.replace(/\/$/, "")}/${normalizeKey(key)}`;
  }

  getProvider() {
    return this.provider;
  }
}

function normalizeKey(key: string) {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
}
