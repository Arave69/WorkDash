"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileTextIcon, FlaskConicalIcon, ListChecksIcon, RadarIcon, SproutIcon, SunIcon, TargetIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "Today", icon: SunIcon },
  { href: "/tasks", label: "Tasks", icon: ListChecksIcon },
  { href: "/goals", label: "Goals", icon: TargetIcon },
  { href: "/growth", label: "Growth", icon: SproutIcon },
  { href: "/radar", label: "Radar", icon: RadarIcon },
  { href: "/lab", label: "Lab", icon: FlaskConicalIcon },
  { href: "/resume", label: "Resume", icon: FileTextIcon },
] as const;

export function Sidebar() {
  const path = usePathname();
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <nav
      aria-label="Main"
      className="flex gap-1 overflow-x-auto border-b border-border bg-surface backdrop-blur-md px-4 py-2 md:w-48 md:shrink-0 md:flex-col md:border-r md:border-b-0 md:px-3 md:py-4"
    >
      <span className="font-hud hidden px-2 pb-4 text-sm text-brand [text-shadow:var(--cc-glow)] md:block">COMMAND//CTR</span>
      {NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(item.href) ? "page" : undefined}
          className={cn(
            "font-hud flex items-center gap-2.5 border-l-2 border-transparent px-3 py-2 text-sm tracking-[0.14em] whitespace-nowrap text-text-muted uppercase transition-colors duration-200 hover:bg-surface-2 hover:text-text",
            isActive(item.href) &&
              "border-brand bg-surface-2 text-brand",
          )}
        >
          <item.icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
