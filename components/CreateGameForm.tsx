"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Select } from "@/components/Select";
import { Textarea } from "@/components/Textarea";
import { genres, styles } from "@/lib/validations";

export function CreateGameForm() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get("title") ?? "").trim();
    const prompt = String(formData.get("prompt") ?? "").trim();
    const genre = String(formData.get("genre") ?? "dodge");
    const style = String(formData.get("style") ?? "pixel");

    setMessage("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, prompt, genre, style }),
      });
      const data = (await response.json()) as { task?: { id: string }; error?: string };

      if (!response.ok || !data.task) {
        setMessage(data.error ?? "Failed to create generation task.");
        return;
      }

      router.push(`/tasks/${data.task.id}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      {message ? <div className="rounded-md bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{message}</div> : null}
      <Input label="Game title" name="title" placeholder="Cosmic Runner" required />
      <Textarea label="Game idea prompt" name="prompt" placeholder="Describe the mini game you want to create." required />
      <div className="grid gap-5 sm:grid-cols-2">
        <Select label="Genre" name="genre" options={[...genres]} />
        <Select label="Style" name="style" options={[...styles]} />
      </div>
      <Button type="submit" disabled={submitting}>
        {submitting ? "Creating task..." : "Generate Game"}
      </Button>
    </form>
  );
}
