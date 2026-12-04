import Link from "next/link";
import { getDb } from "@/server/db/client";
import { listPlanItems } from "@/server/growth/service";
import { KIND_LABEL, PLAN_KINDS } from "@/server/growth/schemas";
import { linkOptions } from "@/server/options";
import { todayKL } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { PlanItemForm } from "@/components/growth/PlanItemForm";
import { PlanItemCard } from "@/components/growth/PlanItemCard";

export default async function GrowthPage({ searchParams }: PageProps<"/growth">) {
  const raw = (await searchParams).kind;
  const kind = PLAN_KINDS.find((k) => k === raw) ?? "skill";
  const db = getDb();
  const { goals } = linkOptions(db);
  const items = listPlanItems(db, kind);
  const today = todayKL();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-hud text-xl uppercase tracking-[0.14em]">Growth</h1>
        <PlanItemForm kind={kind} goals={goals} />
      </div>
      <nav aria-label="Kind" className="flex gap-1 overflow-x-auto">
        {PLAN_KINDS.map((k) => (
          <Link
            key={k}
            href={`/growth?kind=${k}`}
            aria-current={kind === k ? "page" : undefined}
            className={cn("rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-text-muted hover:bg-surface-2", kind === k && "bg-surface-2 text-brand")}
          >
            {KIND_LABEL[k]}s
          </Link>
        ))}
      </nav>
      {!items.length && <p className="py-6 text-center text-sm text-text-muted">No {KIND_LABEL[kind].toLowerCase()}s yet.</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((p) => (
          <PlanItemCard key={p.id} item={p} goals={goals} today={today} />
        ))}
      </div>
    </div>
  );
}
