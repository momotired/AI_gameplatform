"use client";

import { FileUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useState } from "react";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Select } from "@/components/Select";
import { Textarea } from "@/components/Textarea";
import type { Dictionary } from "@/lib/i18n-shared";
import { genres, styles } from "@/lib/validations";

type CreateDictionary = Dictionary["create"];

export function CreateGameForm({ dictionary }: { dictionary: CreateDictionary }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [files, setFiles] = useState<File[]>([]);

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    setFiles(Array.from(event.target.files ?? []));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.delete("assets");
    for (const file of files) {
      formData.append("assets", file);
    }

    setMessage("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        body: formData,
      });
      const data = await parseJsonResponse(response);

      if (!response.ok || !data.task) {
        setMessage(data.error ?? dictionary.failed);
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
      <Input label={dictionary.gameTitle} name="title" placeholder={dictionary.gameTitlePlaceholder} required />
      <Textarea label={dictionary.prompt} name="prompt" placeholder={dictionary.promptPlaceholder} required />
      <div className="grid gap-5 sm:grid-cols-2">
        <Select label={dictionary.genre} name="genre" options={[...genres]} />
        <Select label={dictionary.style} name="style" options={[...styles]} />
      </div>
      <div className="space-y-3">
        <label className="block text-sm font-semibold text-slate-700" htmlFor="assets">
          {dictionary.assets}
        </label>
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-slate-600">
              {dictionary.assetHelp}
            </div>
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm ring-1 ring-slate-300 transition hover:bg-slate-50">
              <FileUp size={16} />
              {dictionary.chooseFiles}
              <input
                id="assets"
                name="assets"
                type="file"
                multiple
                className="sr-only"
                accept="image/*,video/*,audio/*,.zip,application/zip,*/*"
                onChange={handleFiles}
              />
            </label>
          </div>
          {files.length > 0 ? (
            <div className="mt-4 space-y-2">
              {files.map((file, index) => (
                <div key={`${file.name}-${file.size}-${index}`} className="flex items-center justify-between gap-3 rounded-md bg-white px-3 py-2 text-sm text-slate-700">
                  <span className="min-w-0 truncate">{file.name}</span>
                  <span className="shrink-0 text-xs text-slate-500">{formatBytes(file.size)}</span>
                </div>
              ))}
              <button
                type="button"
                className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-950"
                onClick={() => setFiles([])}
              >
                <X size={14} />
                {dictionary.clearFiles}
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <Button type="submit" disabled={submitting}>
        {submitting ? dictionary.submitting : dictionary.submit}
      </Button>
    </form>
  );
}

async function parseJsonResponse(response: Response): Promise<{ task?: { id: string }; error?: string }> {
  const text = await response.text();
  if (!text) {
    return { error: response.ok ? "Empty response from server." : `Request failed with status ${response.status}.` };
  }
  try {
    return JSON.parse(text) as { task?: { id: string }; error?: string };
  } catch {
    return { error: response.ok ? "Invalid response from server." : text.slice(0, 300) };
  }
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}
