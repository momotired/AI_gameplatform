"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "@/components/Button";
import type { EditSpecV1 } from "@/lib/contracts/edit-spec";
import { Textarea } from "@/components/Textarea";

type ModifyGameFormProps = {
  gameId: string;
  editSpec?: EditSpecV1 | null;
};

export function ModifyGameForm({ gameId, editSpec }: ModifyGameFormProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const instruction = String(formData.get("instruction") ?? "").trim();
    const editValues = collectEditValues(formData, editSpec);
    const finalInstruction = [
      instruction,
      editValues ? `Apply these EditSpec parameter changes: ${JSON.stringify(editValues)}` : "",
    ].filter(Boolean).join("\n\n");

    setError("");
    setSubmitting(true);

    try {
      const response = await fetch(`/api/games/${gameId}/edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: finalInstruction }),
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
        required={!editSpec}
      />
      {editSpec?.editableFields?.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {editSpec.editableFields.map((field) => (
            <label key={field.key} className="grid gap-1 text-sm">
              <span className="font-semibold text-slate-700">{field.label}</span>
              {renderEditField(field)}
              <span className="text-xs text-slate-500">{field.description}</span>
            </label>
          ))}
        </div>
      ) : null}
      <Button type="submit" disabled={submitting}>
        {submitting ? "Creating edit task..." : "Modify this game"}
      </Button>
    </form>
  );
}

function renderEditField(field: EditSpecV1["editableFields"][number]) {
  const baseClass = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100";
  if (field.type === "select") {
    return (
      <select name={`edit:${field.key}`} defaultValue={String(field.defaultValue ?? "")} className={baseClass}>
        {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  }
  if (field.type === "boolean") {
    return <input name={`edit:${field.key}`} type="checkbox" defaultChecked={Boolean(field.defaultValue)} className="h-4 w-4 rounded border-slate-300 text-cyan-600" />;
  }
  return (
    <input
      name={`edit:${field.key}`}
      type={field.type === "number" ? "number" : field.type === "color" ? "color" : "text"}
      defaultValue={String(field.defaultValue ?? "")}
      min={field.min}
      max={field.max}
      step={field.type === "number" ? "any" : undefined}
      className={baseClass}
    />
  );
}

function collectEditValues(formData: FormData, editSpec?: EditSpecV1 | null) {
  if (!editSpec?.editableFields?.length) {
    return null;
  }
  const values: Record<string, unknown> = {};
  for (const field of editSpec.editableFields) {
    const key = `edit:${field.key}`;
    if (field.type === "boolean") {
      values[field.key] = formData.has(key);
      continue;
    }
    const rawValue = formData.get(key);
    if (rawValue === null) {
      continue;
    }
    values[field.key] = field.type === "number" ? Number(rawValue) : String(rawValue);
  }
  return values;
}
