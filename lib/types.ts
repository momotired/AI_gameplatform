export type PublicGame = {
  id: string;
  title: string;
  description: string;
  genre: string;
  style: string;
  status: string;
  bundleUrl: string | null;
  manifestUrl: string | null;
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
  bundleUrl: string | null;
  manifestUrl: string | null;
  playCount: number;
  createdAt: string | Date;
};
