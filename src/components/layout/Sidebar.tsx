"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "Today" },
  { href: "/tasks", label: "Tasks" },
  { href: "/goals", label: "Goals" },
  { href: "/growth", label: "Growth" },
  { href: "/radar", label: "Radar" },
  { href: "/lab", label: "Lab" },
  { href: "/resume", label: "Resume" },
] as const;

export function Sidebar() {
  const path = usePathname();
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <nav
      aria-label="Main"
      className="flex gap-1 overflow-x-auto border-b border-border bg-surface backdrop-blur-md px-4 py-2 md:w-48 md:shrink-0 md:flex-col md:border-r md:border-b-0 md:px-3 md:py-4"
    >
      <span className="font-hud hidden px-2 pb-4 text-sm font-semibold text-brand [text-shadow:var(--cc-glow)] md:block">COMMAND//CTR</span>
      {NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(item.href) ? "page" : undefined}
          className={cn(
            "font-hud border-l-2 border-transparent px-3 py-2 text-sm tracking-[0.14em] whitespace-nowrap text-text-muted uppercase transition-colors duration-200 hover:bg-surface-2 hover:text-text",
            isActive(item.href) &&
              "border-brand bg-gradient-to-r from-brand/15 to-transparent text-brand [text-shadow:var(--cc-glow)]",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
