import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** A page's h1, with the same icon its sidebar item uses. */
export function PageTitle({ icon: Icon, className, children }: { icon: LucideIcon; className?: string; children: React.ReactNode }) {
  return (
    // items-start + mt-1: on a title that wraps, the icon sits on the first line (20px icon, 28px line).
    <h1 className={cn("flex items-start gap-2.5 font-hud text-xl uppercase tracking-[0.14em]", className)}>
      <Icon aria-hidden="true" className="mt-1 size-5 shrink-0 text-brand" strokeWidth={1.75} />
      {children}
    </h1>
  );
}
