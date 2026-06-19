"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

type GameCoverProps = {
  src?: string | null;
  title: string;
  genre: string;
  style?: string;
  className?: string;
  sizes?: string;
};

export function GameCover({ src, title, genre, style, className, sizes = "100vw" }: GameCoverProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src && !failed);

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-slate-950", className)}>
      {showImage ? (
        <Image
          src={src as string}
          alt={`${title} cover`}
          fill
          sizes={sizes}
          unoptimized
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#67e8f9,transparent_26%),linear-gradient(135deg,#0f172a,#111827_48%,#164e63)]">
          <div className="rounded-md border border-cyan-300/40 bg-slate-950/55 px-4 py-2 text-sm font-black uppercase tracking-normal text-cyan-100">
            {genre}{style ? ` · ${style}` : ""}
          </div>
        </div>
      )}
    </div>
  );
}
