"use client";

import { Github } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { Button, LinkButton } from "@/components/Button";
import { Input } from "@/components/Input";

export function LoginForm() {
  return (
    <Suspense fallback={<div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm text-sm text-slate-600">Loading login form...</div>}>
      <LoginFormContent />
    </Suspense>
  );
}

function LoginFormContent() {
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
        setError(data.error ?? "Failed to log in.");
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
          {error || oauthErrorMessage(oauthError)}
        </div>
      ) : null}

      <LinkButton href="/api/auth/github" variant="secondary" className="w-full border-slate-900 bg-slate-950 text-white hover:bg-slate-800">
        <Github size={18} />
        Continue with GitHub
      </LinkButton>

      <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        or email
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Input label="Email" name="email" type="email" autoComplete="email" />
        <Input label="Password" name="password" type="password" autoComplete="current-password" />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "Logging in..." : "Login"}
        </Button>
      </form>
    </div>
  );
}

function oauthErrorMessage(error: string | null) {
  if (error === "github_not_configured") {
    return "GitHub OAuth is not configured.";
  }
  if (error === "invalid_oauth_state") {
    return "GitHub login state is invalid or expired. Please try again.";
  }
  return error ? `GitHub login failed: ${error}` : "";
}
