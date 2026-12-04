import { HudPanel } from "@/components/ui/hud-panel";
import { Ring } from "./Ring";
import { CountUp } from "./CountUp";

export function CoreRing({ done, total, completionPct, index, className }: { done: number; total: number; completionPct: number; index?: number; className?: string }) {
  return (
    <HudPanel title="Core" index={index} className={className}>
      <div className="grid place-items-center gap-2 text-center">
        <div className="relative size-[220px] max-w-full">
          <div
            aria-hidden="true"
            className="absolute inset-[22px] rounded-full bg-[conic-gradient(from_0deg,color-mix(in_oklab,var(--cc-accent)_22%,transparent),transparent_25%)]"
            style={{ animation: "hud-spin 4s linear infinite" }}
          />
          <svg viewBox="0 0 220 220" aria-hidden="true" className="animate-spin-slow absolute inset-0">
            <circle cx="110" cy="110" r="104" fill="none" strokeWidth="1" strokeDasharray="3 9" className="stroke-brand/35" />
          </svg>
          <svg viewBox="0 0 220 220" aria-hidden="true" className="animate-spin-rev absolute inset-0">
            <circle cx="110" cy="110" r="96" fill="none" strokeWidth="6" strokeDasharray="40 30 4 30" className="stroke-brand/25" />
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <Ring pct={completionPct} size={220} stroke={8} label="Today's completion" glow />
          </div>
          <div className="absolute inset-0 grid place-content-center gap-1 text-center">
            {total === 0 ? (
              <p className="font-hud text-sm uppercase tracking-widest text-text-muted">0% · no tasks yet</p>
            ) : (
              <>
                <p className="font-hud text-5xl text-brand [text-shadow:var(--cc-glow)]">
                  <CountUp value={completionPct} suffix="%" />
                </p>
                <p className="font-hud text-[10px] uppercase tracking-widest text-text-muted">% day complete</p>
                <p className="text-xs text-text-muted">
                  {done}/{total} tasks
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </HudPanel>
  );
}
