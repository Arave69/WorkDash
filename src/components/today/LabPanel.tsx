import Link from "next/link";
import { HudPanel } from "@/components/ui/hud-panel";
import { CountUp } from "./CountUp";

export function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded border border-border bg-surface-2 p-2 text-center">
      <p className="font-hud text-2xl text-brand [text-shadow:var(--cc-glow)]">
        <CountUp value={value} />
        <span className="sr-only">{value}</span>
      </p>
      <p className="text-[10px] uppercase tracking-widest text-text-muted">{label}</p>
    </div>
  );
}

export function LabPanel({ counts, index, className }: { counts: { active: number; submitted: number; reviewed: number }; index?: number; className?: string }) {
  const empty = counts.active + counts.submitted + counts.reviewed === 0;
  return (
    <HudPanel
      title="Lab"
      index={index}
      className={className}
      action={
        <Link href="/lab" className="text-xs text-brand hover:underline">
          Open lab
        </Link>
      }
    >
      {empty ? (
        <p className="text-sm text-text-muted">No labs yet.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <StatTile label="Active" value={counts.active} />
          <StatTile label="Submitted" value={counts.submitted} />
          <StatTile label="Reviewed" value={counts.reviewed} />
        </div>
      )}
    </HudPanel>
  );
}
