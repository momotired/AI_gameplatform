"use client";

import { Maximize2, Monitor, Smartphone } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/EmptyState";

type GameFrameProps = {
  src?: string | null;
  title: string;
  aspectRatio?: number | null;
  showRuntimeLogs?: boolean;
};

type FrameMode = "landscape" | "portrait";

export function GameFrame({ src, title, aspectRatio, showRuntimeLogs = false }: GameFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const initialRatio = clampRatio(aspectRatio ?? 16 / 9);
  const [mode, setMode] = useState<FrameMode>(initialRatio < 1 ? "portrait" : "landscape");
  const [ratio, setRatio] = useState(initialRatio);
  const [scale, setScale] = useState(0.6);
  const [runtimeLogs, setRuntimeLogs] = useState<Array<{ time: string; type: string; message: string }>>([]);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [frameError, setFrameError] = useState<string | null>(null);
  const [runtimeTimedOut, setRuntimeTimedOut] = useState(false);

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

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      const data = event.data as { type?: string; event?: string; name?: string; message?: string; data?: unknown } | undefined;
      const eventName = data?.event ?? data?.name ?? data?.type;
      if (!eventName || (!eventName.startsWith("GAME_") && eventName !== "GAME_LOG")) {
        return;
      }
      setRuntimeLogs((logs) => [
        ...logs.slice(-49),
        {
          time: new Date().toLocaleTimeString(),
          type: eventName,
          message: data?.message ?? (typeof data?.data === "undefined" ? "" : JSON.stringify(data.data).slice(0, 300)),
        },
      ]);
      setRuntimeTimedOut(false);
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    setFrameLoaded(false);
    setFrameError(null);
    setRuntimeTimedOut(false);
    setRuntimeLogs([]);
    if (!showRuntimeLogs || !src) {
      return;
    }
    const timeout = window.setTimeout(() => {
      setRuntimeTimedOut(true);
    }, 5000);
    return () => window.clearTimeout(timeout);
  }, [showRuntimeLogs, src]);

  const virtualViewport = useMemo(() => {
    if (mode === "portrait") {
      const height = 1440;
      return {
        width: Math.round(Math.min(Math.max(height * ratio, 420), 920)),
        height,
      };
    }

    const width = 1280;
    const canvasHeight = Math.round(width / ratio);
    const pageChromeAllowance = Math.round(Math.min(Math.max(canvasHeight * 0.25, 180), 280));
    return {
      width,
      height: Math.round(Math.min(Math.max(canvasHeight + pageChromeAllowance, 820), 1180)),
    };
  }, [mode, ratio]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) {
      return;
    }

    function updateScale() {
      const availableWidth = shell?.clientWidth ?? 0;
      const maxHeight = mode === "portrait"
        ? Math.min(window.innerHeight * 0.82, 920)
        : Math.min(window.innerHeight * 0.78, 900);
      const nextScale = Math.min(
        availableWidth / virtualViewport.width,
        maxHeight / virtualViewport.height,
        1,
      );
      setScale(Math.max(nextScale, 0.2));
    }

    updateScale();
    const resizeObserver = new ResizeObserver(updateScale);
    resizeObserver.observe(shell);
    window.addEventListener("resize", updateScale);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, [mode, virtualViewport.height, virtualViewport.width]);

  const fittedSize = useMemo(() => ({
    width: Math.round(virtualViewport.width * scale),
    height: Math.round(virtualViewport.height * scale),
  }), [scale, virtualViewport.height, virtualViewport.width]);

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
    <div className="min-w-0 rounded-lg border border-slate-300 bg-slate-950 p-3 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-slate-300">
        <span className="inline-flex items-center gap-2">
          {mode === "portrait" ? <Smartphone size={15} /> : <Monitor size={15} />}
          {mode === "portrait" ? "Portrait runtime" : "Landscape runtime"} · fit {Math.round(scale * 100)}%
        </span>
        <a href={src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cyan-200 hover:text-cyan-100">
          <Maximize2 size={14} />
          Open full page
        </a>
      </div>
      <div ref={shellRef} className="flex min-w-0 max-w-full justify-center overflow-hidden">
        <div
          className="max-w-full overflow-hidden rounded-md border border-slate-700 bg-black"
          style={{
            width: fittedSize.width,
            height: fittedSize.height,
          }}
        >
          <iframe
            ref={iframeRef}
            src={src}
            title={title}
            sandbox="allow-scripts"
            className="border-0 bg-black"
            loading="eager"
            onLoad={() => {
              setFrameLoaded(true);
              setFrameError(null);
              detectFrameSize();
            }}
            onError={() => {
              setFrameError("Iframe failed to load.");
            }}
            scrolling="no"
            style={{
              width: virtualViewport.width,
              height: virtualViewport.height,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          />
        </div>
      </div>
      {showRuntimeLogs ? (
        <div className="mt-3 rounded-md border border-slate-700 bg-black p-3 font-mono text-xs leading-5 text-cyan-100">
          <div className="mb-2 font-sans text-sm font-bold text-white">Runtime events</div>
          <div className="mb-2 break-all font-sans text-[11px] text-slate-400">iframe: {src}</div>
          <div className="max-h-40 overflow-auto">
            {runtimeLogs.length > 0 ? runtimeLogs.map((log, index) => (
              <div key={`${log.time}-${log.type}-${index}`}>
                <span className="text-slate-500">{log.time}</span> <span className="text-emerald-300">{log.type}</span> {log.message}
              </div>
            )) : (
              <div className={runtimeTimedOut || frameError ? "text-amber-200" : undefined}>
                {frameError ?? (runtimeTimedOut
                  ? `No runtime events after 5s. Frame loaded: ${frameLoaded ? "yes" : "no"}. Check whether the artifact URL is reachable and the game posts GAME_* events.`
                  : "Waiting for iframe runtime events...")}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function clampRatio(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return 16 / 9;
  }

  return Math.min(Math.max(value, 9 / 20), 21 / 9);
}
