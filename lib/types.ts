export type PublicGame = {
  id: string;
  title: string;
  description: string;
  genre: string;
  style: string;
  status: string;
  coverUrl?: string | null;
  bundleUrl: string | null;
  manifestUrl: string | null;
  sourceType?: string;
  tags?: string;
  publishedAt?: string | Date | null;
  playCount: number;
  creator: {
    nickname: string;
  };
};

export type MyGame = {
  id: string;
  title: string;
  description: string;
  genre: string;
  style: string;
  status: string;
  sourceType?: string;
  tags?: string;
  bundleUrl: string | null;
  manifestUrl: string | null;
  playCount: number;
  createdAt: string | Date;
};
