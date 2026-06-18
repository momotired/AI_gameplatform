export type StoredObject = {
  url: string;
  path: string;
};

export type PutObjectInput = {
  key: string;
  content: string | Buffer;
  contentType?: string;
};

export interface StorageService {
  putObject(input: PutObjectInput): Promise<StoredObject>;
  getPublicUrl(key: string): string;
}
