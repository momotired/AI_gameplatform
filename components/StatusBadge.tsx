import { cn } from "@/lib/utils";

type StatusBadgeProps = {
  status: string;
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const published = status === "published";

  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold",
        published ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-700",
      )}
    >
      {status}
    </span>
  );
}
