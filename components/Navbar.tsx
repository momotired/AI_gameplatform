"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/Button";
import { cn } from "@/lib/utils";

type User = {
  id: string;
  email: string;
  nickname: string;
  role: "USER" | "ADMIN";
};

const publicNavLinks = [{ href: "/", label: "Home" }];
const authedNavLinks = [
  { href: "/create", label: "Create" },
  { href: "/my-games", label: "My Games" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await response.json()) as { user: User | null };
        if (mounted) {
          setUser(data.user);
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
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/");
    router.refresh();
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
          {loading ? null : user ? (
            <>
              <span className="rounded-md bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700">
                {user.nickname} · {user.role}
              </span>
              <Button variant="secondary" onClick={handleLogout}>
                <LogOut size={16} />
                Logout
              </Button>
            </>
          ) : (
            <>
              <LinkButton href="/login" variant="ghost">
                Login
              </LinkButton>
              <LinkButton href="/register" variant="primary">
                Register
              </LinkButton>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
