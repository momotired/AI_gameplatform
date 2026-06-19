"use client";

import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import type { Locale } from "@/lib/i18n-shared";

type LanguageToggleProps = {
  locale: Locale;
  label: string;
  onLocaleChange?: (locale: Locale) => void;
};

export function LanguageToggle({ locale, label, onLocaleChange }: LanguageToggleProps) {
  const router = useRouter();
  const nextLocale = locale === "zh" ? "en" : "zh";

  async function switchLanguage() {
    const response = await fetch("/api/i18n/locale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: nextLocale }),
    });
    if (response.ok) {
      onLocaleChange?.(nextLocale);
    }
    router.refresh();
  }

  return (
    <Button type="button" variant="ghost" onClick={switchLanguage} className="px-3">
      <Languages size={16} />
      {label}
    </Button>
  );
}
