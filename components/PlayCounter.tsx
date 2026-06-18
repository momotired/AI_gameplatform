"use client";

import { useEffect, useRef, useState } from "react";

type PlayCounterProps = {
  gameId: string;
  initialPlayCount: number;
  published: boolean;
};

export function PlayCounter({ gameId, initialPlayCount, published }: PlayCounterProps) {
  const [playCount, setPlayCount] = useState(initialPlayCount);
  const hasIncrementedRef = useRef(false);

  useEffect(() => {
    if (!published || hasIncrementedRef.current) {
      return;
    }

    hasIncrementedRef.current = true;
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
