import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function HudPanel({
  title, icon: Icon, tag, action, index, className, children,
}: {
  title: string;
  icon?: LucideIcon;
  tag?: React.ReactNode;
  action?: React.ReactNode;
  index?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn("hud-panel px-4 py-3.5", className)}
      style={{ "--i": index ?? 0 } as React.CSSProperties}
    >
      <header className="mb-3 flex items-center gap-2">
        <h2 id={id} className="hud-title">
          {Icon && <Icon aria-hidden="true" className="size-3.5" strokeWidth={1.75} />}
          {title}
        </h2>
        {tag != null && (
          <span className="rounded-full border border-border px-2 py-0.5 text-xs text-text-muted tabular-nums">
            {tag}
          </span>
        )}
        {action != null && <div className="ml-auto">{action}</div>}
      </header>
      {children}
    </section>
  );
}
