"use client";

import { Github } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { Button, LinkButton } from "@/components/Button";
import { Input } from "@/components/Input";
import type { Dictionary } from "@/lib/i18n-shared";

type LoginDictionary = Dictionary["login"];

export function LoginForm({ dictionary }: { dictionary: LoginDictionary }) {
  return (
    <Suspense fallback={<div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">{dictionary.loading}</div>}>
      <LoginFormContent dictionary={dictionary} />
    </Suspense>
  );
}

function LoginFormContent({ dictionary }: { dictionary: LoginDictionary }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const oauthError = searchParams.get("error");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    setError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(data.error ?? dictionary.failed);
        return;
      }

      router.push("/");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      {error || oauthError ? (
        <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || oauthErrorMessage(oauthError, dictionary)}
        </div>
      ) : null}

      <LinkButton href="/api/auth/github" variant="secondary" className="w-full border-slate-900 bg-slate-950 text-white hover:bg-slate-800">
        <Github size={18} />
        {dictionary.github}
      </LinkButton>

      <LinkButton href="/api/auth/google" variant="secondary" className="w-full border-slate-300 bg-white text-slate-900 hover:bg-slate-50">
        <span className="inline-flex size-5 items-center justify-center rounded-full border border-slate-300 text-sm font-black text-blue-600">G</span>
        {dictionary.google}
      </LinkButton>

      <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        {dictionary.emailDivider}
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Input label={dictionary.email} name="email" type="email" autoComplete="email" />
        <Input label={dictionary.password} name="password" type="password" autoComplete="current-password" />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? dictionary.submitting : dictionary.submit}
        </Button>
      </form>
    </div>
  );
}

function oauthErrorMessage(error: string | null, dictionary?: LoginDictionary) {
  if (error === "github_not_configured") {
    return dictionary?.githubNotConfigured ?? "GitHub OAuth is not configured.";
  }
  if (error === "invalid_oauth_state") {
    return dictionary?.invalidState ?? "GitHub login state is invalid or expired. Please try again.";
  }
  if (error === "google_not_implemented") {
    return dictionary?.googleNotImplemented ?? "Google login is not implemented yet.";
  }
  return error ? `${dictionary?.oauthFailed ?? "GitHub login failed"}: ${error}` : "";
}
