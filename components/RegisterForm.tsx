"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import type { Dictionary } from "@/lib/i18n-shared";
import { isValidEmail } from "@/lib/validations";

type FormErrors = Partial<Record<"nickname" | "email" | "password" | "confirmPassword", string>>;
type RegisterDictionary = Dictionary["register"];

export function RegisterForm({ dictionary }: { dictionary: RegisterDictionary }) {
  const router = useRouter();
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nickname = String(formData.get("nickname") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const nextErrors: FormErrors = {};

    if (!nickname) {
      nextErrors.nickname = dictionary.nicknameRequired;
    }
    if (!isValidEmail(email)) {
      nextErrors.email = dictionary.emailInvalid;
    }
    if (password.length < 6) {
      nextErrors.password = dictionary.passwordShort;
    }
    if (password !== confirmPassword) {
      nextErrors.confirmPassword = dictionary.passwordMismatch;
    }

    setErrors(nextErrors);
    setFormError("");

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname, email, password }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setFormError(data.error ?? dictionary.failed);
        return;
      }

      router.push("/");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      {formError ? <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{formError}</div> : null}
      <Input label={dictionary.nickname} name="nickname" error={errors.nickname} autoComplete="nickname" />
      <Input label={dictionary.email} name="email" type="email" error={errors.email} autoComplete="email" />
      <Input label={dictionary.password} name="password" type="password" error={errors.password} autoComplete="new-password" />
      <Input
        label={dictionary.confirmPassword}
        name="confirmPassword"
        type="password"
        error={errors.confirmPassword}
        autoComplete="new-password"
      />
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? dictionary.submitting : dictionary.submit}
      </Button>
    </form>
  );
}
