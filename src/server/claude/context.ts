import type { Db } from "@/server/db/client";
import { listTasksForDay } from "@/server/tasks/service";
import { listGoals } from "@/server/goals/service";
import { listPlanItems } from "@/server/growth/service";
import { labs } from "@/server/db/schema";
import { desc, inArray } from "drizzle-orm";
import { fmtMin } from "@/lib/format";

const MAX_CHARS = 8000; // ~2,000 tokens (spec §6.4)
const TRUNCATED = "…(truncated)";

/** Compact, id-tagged summary of the owner's current work. Advice mode only. */
export function buildContext(db: Db, today: string): string {
  const tasks = listTasksForDay(db, today).filter((t) => t.source !== "email").map((t) => {
    const time = t.estimateMin ? ` est ${fmtMin(t.estimateMin)}` : "";
    return `[${t.id}] ${t.title} (${t.status}, P${t.priority}${time}${t.goalId ? `, goal ${t.goalId}` : ""})`;
  });
  const goals = listGoals(db, { status: "active" }).map(
    (g) => `[${g.id}] ${g.title} (${g.horizon}, ${g.progress}%${g.targetDate ? `, target ${g.targetDate}` : ""})`,
  );
  const items = listPlanItems(db)
    .filter((p) => p.status === "in_progress")
    .map((p) => `[${p.id}] ${p.kind}: ${p.title}${p.targetDate ? ` (target ${p.targetDate})` : ""}`);

  const lab = db.select().from(labs).where(inArray(labs.status, ["active", "submitted"])).orderBy(desc(labs.updatedAt), desc(labs.id)).get();

  const section = (name: string, lines: string[]) => `${name}\n${lines.length ? lines.join("\n") : "(none)"}`;
  const text = [
    `Today is ${today} (Asia/Kuala_Lumpur).`,
    section("TODAY'S TASKS", tasks),
    section("ACTIVE GOALS", goals),
    section("IN-PROGRESS PLAN ITEMS", items),
    section("ACTIVE LAB", lab ? [`[${lab.id}] ${lab.title.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").slice(0, 120)} (${lab.scenarioType}, ${lab.runtime}, ${lab.status})`] : []),
  ].join("\n\n");

  if (text.length <= MAX_CHARS) return text;
  const cut = text.slice(0, MAX_CHARS - TRUNCATED.length - 1);
  return `${cut.slice(0, cut.lastIndexOf("\n"))}\n${TRUNCATED}`;
}
