"use client";

import { Maximize2, Monitor, Smartphone } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import { cn } from "@/lib/utils";

type GameFrameProps = {
  src?: string | null;
  title: string;
  aspectRatio?: number | null;
};

type FrameMode = "landscape" | "portrait";

export function GameFrame({ src, title, aspectRatio }: GameFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const initialRatio = clampRatio(aspectRatio ?? 16 / 9);
  const [mode, setMode] = useState<FrameMode>(initialRatio < 1 ? "portrait" : "landscape");
  const [ratio, setRatio] = useState(initialRatio);

  useEffect(() => {
    function updateFromViewport() {
      const portrait = window.innerHeight > window.innerWidth;
      if (portrait && !aspectRatio) {
        setMode("portrait");
        setRatio((current) => (current > 1 ? 9 / 16 : current));
      }
    }

    updateFromViewport();
    window.addEventListener("resize", updateFromViewport);
    return () => window.removeEventListener("resize", updateFromViewport);
  }, [aspectRatio]);

  const frameStyle = useMemo(() => {
    const maxHeight = mode === "portrait" ? "min(82vh, 900px)" : "min(76vh, 760px)";
    const maxWidth = mode === "portrait" ? `min(100%, calc(${maxHeight} * ${ratio}))` : "100%";
    return {
      aspectRatio: `${ratio}`,
      maxHeight,
      maxWidth,
    };
  }, [mode, ratio]);

  if (!src) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <EmptyState message="Game bundle is not available." />
      </div>
    );
  }

  function detectFrameSize() {
    const iframe = iframeRef.current;
    try {
      if (!iframe?.contentDocument) {
        return;
      }

      const canvas = iframe.contentDocument.querySelector("canvas");
      const width = Number(canvas?.getAttribute("width") ?? canvas?.clientWidth ?? 0);
      const height = Number(canvas?.getAttribute("height") ?? canvas?.clientHeight ?? 0);

      if (width > 0 && height > 0) {
        const nextRatio = width / height;
        setRatio(clampRatio(nextRatio));
        setMode(nextRatio < 1 ? "portrait" : "landscape");
        return;
      }

      const body = iframe.contentDocument.body;
      if (body?.scrollWidth && body.scrollHeight) {
        const nextRatio = body.scrollWidth / body.scrollHeight;
        setRatio(clampRatio(nextRatio));
        setMode(nextRatio < 1 ? "portrait" : "landscape");
      }
    } catch {
      // Keep the server-provided ratio when sandbox isolation blocks DOM inspection.
    }
  }

  return (
    <div className="rounded-lg border border-slate-300 bg-slate-950 p-3 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-slate-300">
        <span className="inline-flex items-center gap-2">
          {mode === "portrait" ? <Smartphone size={15} /> : <Monitor size={15} />}
          {mode === "portrait" ? "Portrait runtime" : "Landscape runtime"}
        </span>
        <a href={src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cyan-200 hover:text-cyan-100">
          <Maximize2 size={14} />
          Open full page
        </a>
      </div>
      <div className="flex justify-center">
        <div
          className={cn(
            "w-full overflow-hidden rounded-md border border-slate-700 bg-black",
            mode === "portrait" ? "mx-auto" : "",
          )}
          style={frameStyle}
        >
          <iframe
            ref={iframeRef}
            src={src}
            title={title}
            sandbox="allow-scripts"
            className="h-full w-full border-0"
            loading="eager"
            onLoad={detectFrameSize}
          />
        </div>
      </div>
    </div>
  );
}

function clampRatio(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return 16 / 9;
  }

  return Math.min(Math.max(value, 9 / 20), 21 / 9);
}
