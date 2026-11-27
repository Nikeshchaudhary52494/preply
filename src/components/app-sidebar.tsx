"use client";

import {
  BarChart3,
  FileUp,
  History,
  LayoutDashboard,
  ListOrdered,
  Menu,
  PlusCircle,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trophy,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/app/auth/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tests/new", label: "Create test", icon: PlusCircle },
  { href: "/import", label: "Import", icon: FileUp },
  { href: "/history", label: "History", icon: History },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/revision", label: "Revision", icon: RotateCcw },
  { href: "/challenges", label: "Challenges", icon: Trophy },
  { href: "/leaderboard", label: "Leaderboard", icon: ListOrdered },
  { href: "/settings", label: "Settings", icon: Settings },
];
const ADMIN_LINK = { href: "/admin", label: "Admin", icon: ShieldCheck };

function SidebarContent({
  email,
  isAdmin,
  onNavigate,
}: {
  email: string;
  isAdmin: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link
        href="/dashboard"
        aria-label="Preply home"
        onClick={onNavigate}
        className="px-2 pt-1"
      >
        <Logo />
      </Link>
      <nav aria-label="Main" className="flex flex-col gap-1">
        {(isAdmin ? [...LINKS, ADMIN_LINK] : LINKS).map(
          ({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-full border px-3.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-lime border-lime-strong text-foreground font-semibold"
                    : "text-muted-foreground hover:bg-background hover:text-foreground border-transparent",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {label}
              </Link>
            );
          },
        )}
      </nav>
      <div className="mt-auto space-y-3 border-t px-2 pt-4">
        <p className="text-muted-foreground truncate text-sm" title={email}>
          {email}
        </p>
        <form action={signOut}>
          <Button type="submit" variant="outline" className="w-full">
            Sign out
          </Button>
        </form>
      </div>
    </div>
  );
}

// Desktop: sticky left sidebar. Mobile: top bar + slide-in panel (a modal dialog while open).
export function AppSidebar({
  email,
  isAdmin,
}: {
  email: string;
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {/* Grey column spans the full page height; the links stay pinned while scrolling. */}
      <aside className="bg-muted hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-dvh">
          <SidebarContent email={email} isAdmin={isAdmin} />
        </div>
      </aside>

      <header className="bg-background/95 sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 backdrop-blur lg:hidden">
        <Link href="/dashboard" aria-label="Preply home">
          <Logo />
        </Link>
        <Button
          variant="outline"
          size="icon"
          aria-label="Open menu"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Menu aria-hidden />
        </Button>
      </header>

      {open && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="bg-muted absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
              className="absolute top-3 right-3"
              autoFocus
            >
              <X aria-hidden />
            </Button>
            <SidebarContent
              email={email}
              isAdmin={isAdmin}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  );
}
