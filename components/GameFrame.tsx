import { EmptyState } from "@/components/EmptyState";

type GameFrameProps = {
  src?: string | null;
  title: string;
};

export function GameFrame({ src, title }: GameFrameProps) {
  if (!src) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <EmptyState message="Game bundle is not available." />
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-950 shadow-sm">
      <div className="aspect-video w-full">
        <iframe
          src={src}
          title={title}
          sandbox="allow-scripts"
          className="h-full w-full border-0"
          loading="eager"
        />
      </div>
    </div>
  );
}
