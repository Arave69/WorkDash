import Link from "next/link";
import { FlaskConicalIcon } from "lucide-react";
import { HudPanel } from "@/components/ui/hud-panel";

type Row = { href: string; label: string; detail: string };

/** Lab, growth and resume counts as one compact list: secondary to the day's plan. */
export function PracticePanel({
  lab,
  growth,
  bullets,
  index,
  className,
}: {
  lab: { active: number; submitted: number; reviewed: number };
  growth: { inProgress: number; certsDone: number };
  bullets: number;
  index?: number;
  className?: string;
}) {
  const labTotal = lab.active + lab.submitted + lab.reviewed;
  const rows: Row[] = [
    { href: "/lab", label: "Lab", detail: labTotal ? `${lab.active} active · ${lab.submitted} submitted · ${lab.reviewed} reviewed` : "No labs yet" },
    { href: "/growth", label: "Growth", detail: `${growth.inProgress} in progress · ${growth.certsDone} certs done` },
    { href: "/resume", label: "Resume", detail: `${bullets} bullet${bullets === 1 ? "" : "s"}` },
  ];
  return (
    <HudPanel title="Lab & growth" icon={FlaskConicalIcon} index={index} className={className}>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.href}>
            <Link href={r.href} className="flex items-baseline gap-3 py-2 text-sm hover:text-brand">
              <span className="w-16 shrink-0 font-hud text-xs uppercase tracking-widest text-brand">{r.label}</span>
              <span className="min-w-0 flex-1 text-text-muted tabular-nums">{r.detail}</span>
            </Link>
          </li>
        ))}
      </ul>
    </HudPanel>
  );
}
