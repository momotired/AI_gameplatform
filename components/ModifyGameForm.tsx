"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "@/components/Button";
import { Textarea } from "@/components/Textarea";

type ModifyGameFormProps = {
  gameId: string;
};

export function ModifyGameForm({ gameId }: ModifyGameFormProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const instruction = String(formData.get("instruction") ?? "").trim();

    setError("");
    setSubmitting(true);

    try {
      const response = await fetch(`/api/games/${gameId}/edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction }),
      });
      const data = (await response.json()) as { task?: { id: string }; error?: string };

      if (!response.ok || !data.task) {
        setError(data.error ?? "Failed to create edit task.");
        return;
      }

      router.push(`/tasks/${data.task.id}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4">
      {error ? <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}
      <Textarea
        label="Modify this game"
        name="instruction"
        placeholder="Slow down the player, add a countdown, and make the background neon."
        required
      />
      <Button type="submit" disabled={submitting}>
        {submitting ? "Creating edit task..." : "Modify this game"}
      </Button>
    </form>
  );
}
