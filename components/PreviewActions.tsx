"use client";

import { Send, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";

type PreviewActionsProps = {
  gameId: string;
  status: string;
};

export function PreviewActions({ gameId, status }: PreviewActionsProps) {
  const router = useRouter();
  const [currentStatus, setCurrentStatus] = useState(status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function updateStatus(action: "publish" | "unpublish") {
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`/api/games/${gameId}/${action}`, {
        method: "POST",
      });
      const data = (await response.json()) as { game?: { status: string }; error?: string };

      if (!response.ok || !data.game) {
        setError(data.error ?? "Failed to update game.");
        return;
      }

      setCurrentStatus(data.game.status);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {error ? <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}
      {currentStatus === "published" ? (
        <Button variant="secondary" onClick={() => updateStatus("unpublish")} disabled={busy}>
          <Undo2 size={16} />
          Unpublish
        </Button>
      ) : (
        <Button onClick={() => updateStatus("publish")} disabled={busy}>
          <Send size={16} />
          Publish
        </Button>
      )}
    </div>
  );
}
