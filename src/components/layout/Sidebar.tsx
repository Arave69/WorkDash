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
      className="flex gap-1 overflow-x-auto border-b border-border bg-surface px-4 py-2 md:w-48 md:shrink-0 md:flex-col md:border-r md:border-b-0 md:px-3 md:py-4"
    >
      <span className="hidden px-2 pb-4 text-sm font-semibold text-text-muted md:block">Command Center</span>
      {NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(item.href) ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-2 text-sm whitespace-nowrap text-text-muted hover:bg-surface-2 hover:text-text",
            isActive(item.href) && "bg-surface-2 text-brand",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
