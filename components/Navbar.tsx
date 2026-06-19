"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogIn, LogOut, Sparkles, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/Button";
import { LanguageToggle } from "@/components/LanguageToggle";
import { dictionaries, type Locale } from "@/lib/i18n-shared";
import { cn } from "@/lib/utils";

type User = {
  id: string;
  email: string;
  nickname: string;
  role: "USER" | "ADMIN";
};

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [locale, setLocale] = useState<Locale>("en");
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const dictionary = dictionaries[locale].nav;
  const publicNavLinks = [{ href: "/", label: dictionary.home }];
  const authedNavLinks = [
    { href: "/create", label: dictionary.create },
    { href: "/my-games", label: dictionary.myGames },
  ];

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await response.json()) as { user: User | null; locale?: Locale };
        if (mounted) {
          setUser(data.user);
          if (data.locale === "zh" || data.locale === "en") {
            setLocale(data.locale);
          }
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadUser();

    return () => {
      mounted = false;
    };
  }, [pathname]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      router.replace("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-lg font-black text-slate-950">
            <span className="inline-flex size-9 items-center justify-center rounded-md bg-cyan-600 text-white">
              <Sparkles size={18} />
            </span>
            GameForge AI
          </Link>
        </div>

        <nav className="flex flex-wrap items-center gap-2">
          {[...publicNavLinks, ...(user ? authedNavLinks : [])].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950",
                pathname === link.href && "bg-slate-100 text-slate-950",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <LanguageToggle locale={locale} label={dictionary.language} onLocaleChange={setLocale} />
          {loading ? (
            <span className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-500">
              <span className="size-2 rounded-full bg-slate-400" />
              {dictionary.checking}
            </span>
          ) : user ? (
            <>
              <span className="inline-flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
                <span className="size-2 rounded-full bg-emerald-500" />
                {dictionary.signedIn}
              </span>
              <span className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700">
                <UserRound size={16} />
                {user.nickname} · {user.role}
              </span>
              <Button variant="secondary" onClick={handleLogout} disabled={loggingOut}>
                <LogOut size={16} />
                {loggingOut ? dictionary.loggingOut : dictionary.logout}
              </Button>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600">
                <span className="size-2 rounded-full bg-slate-400" />
                {dictionary.guest}
              </span>
              <LinkButton href="/login" variant="ghost">
                <LogIn size={16} />
                {dictionary.login}
              </LinkButton>
              <LinkButton href="/register" variant="primary">
                {dictionary.register}
              </LinkButton>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
