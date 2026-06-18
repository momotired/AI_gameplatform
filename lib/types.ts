export type PublicGame = {
  id: string;
  title: string;
  description: string;
  genre: string;
  style: string;
  status: string;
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
  playCount: number;
  createdAt: string | Date;
};
