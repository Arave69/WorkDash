import Link from "next/link";
import { redirect } from "next/navigation";
import { SproutIcon } from "lucide-react";
import { navTabCls } from "@/lib/navTab";
import { PillNav } from "@/components/ui/pill-nav";
import { PageTitle } from "@/components/ui/page-title";
import { getDb } from "@/server/db/client";
import { listPlanItems } from "@/server/growth/service";
import { KIND_LABEL, PLAN_KINDS } from "@/server/growth/schemas";
import { linkOptions } from "@/server/options";
import { todayKL } from "@/lib/dates";
import { PlanItemForm } from "@/components/growth/PlanItemForm";
import { PlanItemCard } from "@/components/growth/PlanItemCard";

export default async function GrowthPage({ searchParams }: PageProps<"/growth">) {
  const raw = (await searchParams).kind;
  if (raw === "project") redirect("/projects"); // old bookmarks: projects moved out of Growth
  const kind = PLAN_KINDS.find((k) => k === raw) ?? "skill";
  const db = getDb();
  const { goals } = linkOptions(db);
  const items = listPlanItems(db, kind);
  const today = todayKL();

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <PageTitle icon={SproutIcon}>Growth</PageTitle>
          <PlanItemForm kind={kind} goals={goals} />
        </div>
        <PillNav label="Kind">
          {PLAN_KINDS.map((k) => (
            <Link
              key={k}
              href={`/growth?kind=${k}`}
              aria-current={kind === k ? "page" : undefined}
              className={navTabCls(kind === k)}
            >
              {KIND_LABEL[k]}s
            </Link>
          ))}
        </PillNav>
      </div>
      {!items.length && <p className="hud-strip py-6 text-center text-sm text-text-muted">No {KIND_LABEL[kind].toLowerCase()}s yet.</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((p) => (
          <PlanItemCard key={p.id} item={p} goals={goals} today={today} />
        ))}
      </div>
    </div>
  );
}
