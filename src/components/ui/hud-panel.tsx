import { useId } from "react";
import { cn } from "@/lib/utils";

export function HudPanel({
  title, tag, action, index, className, children,
}: {
  title: string;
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
        <h2 id={id} className="hud-title">{title}</h2>
        {tag != null && (
          <span className="rounded border border-border-strong px-1.5 py-0.5 font-hud text-[10px] uppercase tracking-widest text-text-muted">
            {tag}
          </span>
        )}
        {action != null && <div className="ml-auto">{action}</div>}
      </header>
      {children}
    </section>
  );
}
