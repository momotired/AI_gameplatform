"use client";

import { useEffect, useState } from "react";

type PlayCounterProps = {
  gameId: string;
  initialPlayCount: number;
  published: boolean;
};

export function PlayCounter({ gameId, initialPlayCount, published }: PlayCounterProps) {
  const [playCount, setPlayCount] = useState(initialPlayCount);

  useEffect(() => {
    if (!published) {
      return;
    }

    let cancelled = false;

    async function incrementPlayCount() {
      const response = await fetch(`/api/games/${gameId}/play`, { method: "POST" });
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as { game?: { playCount: number } };
      if (!cancelled && data.game) {
        setPlayCount(data.game.playCount);
      }
    }

    incrementPlayCount();

    return () => {
      cancelled = true;
    };
  }, [gameId, published]);

  return <span>{playCount} plays</span>;
}
