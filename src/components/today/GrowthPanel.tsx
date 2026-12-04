import Link from "next/link";
import { HudPanel } from "@/components/ui/hud-panel";
import { StatTile } from "./LabPanel";

export function GrowthPanel({ inProgress, certsDone, bullets, index, className }: { inProgress: number; certsDone: number; bullets: number; index?: number; className?: string }) {
  const empty = inProgress + certsDone + bullets === 0;
  return (
    <HudPanel
      title="Growth · Resume"
      index={index}
      className={className}
      action={
        <span className="flex gap-3 text-xs">
          <Link href="/growth" className="text-brand hover:underline">
            Growth
          </Link>
          <Link href="/resume" className="text-brand hover:underline">
            Resume
          </Link>
        </span>
      }
    >
      {empty ? (
        <p className="text-sm text-text-muted">Nothing in growth or resume yet.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <StatTile label="In progress" value={inProgress} />
          <StatTile label="Certs done" value={certsDone} />
          <StatTile label="Bullets" value={bullets} />
        </div>
      )}
    </HudPanel>
  );
}
