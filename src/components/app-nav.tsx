"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  ["/dashboard", "Dashboard"],
  ["/tests/new", "Create test"],
  ["/import", "Import"],
  ["/history", "History"],
  ["/analytics", "Analytics"],
  ["/revision", "Revision"],
  ["/settings", "Settings"],
] as const;

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2"
    >
      {LINKS.map(([href, label]) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-sm transition-colors",
              active
                ? "bg-lime ring-lime-strong text-foreground font-semibold ring-1"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
