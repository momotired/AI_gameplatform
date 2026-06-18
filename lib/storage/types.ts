export type StoredObject = {
  url: string;
  key: string;
  provider: string;
  path?: string;
};

export type PutObjectInput = {
  key: string;
  content: string | Buffer;
  contentType?: string;
};

export interface StorageService {
  putObject(input: PutObjectInput): Promise<StoredObject>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  deletePrefix(prefix: string): Promise<void>;
  getPublicUrl(key: string): string;
  getProvider(): string;
}
