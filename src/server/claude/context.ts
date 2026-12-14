import type { Db } from "@/server/db/client";
import { listTasksForDay } from "@/server/tasks/service";
import { listGoals } from "@/server/goals/service";
import { listPlanItems } from "@/server/growth/service";
import { visibleProjectIds, yearsLabel } from "@/server/projects/service";
import { STATUS_LABEL } from "@/server/projects/schemas";
import { labs, projectEntries, projectTags, projects, tags } from "@/server/db/schema";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { fmtMin } from "@/lib/format";

const MAX_CHARS = 8000; // ~2,000 tokens (spec §6.4)
const PROJECTS_MAX_CHARS = 1500; // own share of the cap, so projects cannot push out tasks and goals
const TRUNCATED = "…(truncated)";
export const oneLine = (s: string) => s.replace(/[\p{Cc}\u2028\u2029]+/gu, " ");

/** Compact, id-tagged summary of the owner's current work. Advice mode only. */
export function buildContext(db: Db, today: string): string {
  const visible = visibleProjectIds(db);
  // Email tasks and tasks of a hidden project never reach Claude.
  const shown = (t: { source: string; projectId: string | null }) => t.source !== "email" && (t.projectId == null || visible.has(t.projectId));
  const tasks = listTasksForDay(db, today).filter(shown).map((t) => {
    const time = t.estimateMin ? ` est ${fmtMin(t.estimateMin)}` : "";
    return `[${t.id}] ${t.title} (${t.status}, P${t.priority}${time}${t.goalId ? `, goal ${t.goalId}` : ""})`;
  });
  const goals = listGoals(db, { status: "active" }).map(
    (g) => `[${g.id}] ${g.title} (${g.horizon}, ${g.progress}%${g.targetDate ? `, target ${g.targetDate}` : ""})`,
  );
  const items = listPlanItems(db)
    .filter((p) => p.status === "in_progress")
    .map((p) => `[${p.id}] ${p.kind}: ${p.title}${p.targetDate ? ` (target ${p.targetDate})` : ""}`);

  const projectLines: string[] = [];
  let projectChars = "PROJECTS".length;
  for (const p of db.select().from(projects).orderBy(desc(projects.updatedAt), desc(projects.id)).all()) {
    if (!visible.has(p.id)) continue; // tags and problems are only read for visible projects
    const years = yearsLabel(p);
    const tagNames = db
      .select({ name: tags.name })
      .from(projectTags)
      .innerJoin(tags, eq(tags.id, projectTags.tagId))
      .where(eq(projectTags.projectId, p.id))
      .orderBy(asc(tags.name))
      .limit(8) // a long tag list must not make one line eat the section
      .all()
      .map((t) => oneLine(t.name));
    const problems = db
      .select({ text: projectEntries.text })
      .from(projectEntries)
      .where(and(eq(projectEntries.projectId, p.id), eq(projectEntries.kind, "problem")))
      .orderBy(asc(projectEntries.sortOrder), asc(projectEntries.id))
      .limit(3)
      .all()
      .map((e) => oneLine(e.text))
      .map((t) => (t.length > 80 ? `${t.slice(0, 79)}…` : t));
    const line =
      `[${p.id}] ${oneLine(p.name)} (${STATUS_LABEL[p.status]}${years ? `, ${years}` : ""})` +
      (tagNames.length ? `: ${tagNames.join(", ")}` : "") +
      (problems.length ? `; problems: ${problems.join("; ")}` : "");
    if (projectChars + 1 + line.length > PROJECTS_MAX_CHARS) continue; // whole lines only; later, shorter ones may still fit
    projectChars += 1 + line.length;
    projectLines.push(line);
  }

  const lab = db.select().from(labs).where(inArray(labs.status, ["active", "submitted"])).orderBy(desc(labs.updatedAt), desc(labs.id)).get();

  const section = (name: string, lines: string[]) => `${name}\n${lines.length ? lines.join("\n") : "(none)"}`;
  const text = [
    `Today is ${today} (Asia/Kuala_Lumpur).`,
    section("TODAY'S TASKS", tasks),
    section("ACTIVE GOALS", goals),
    ...(projectLines.length ? [section("PROJECTS", projectLines)] : []),
    section("IN-PROGRESS PLAN ITEMS", items),
    section("ACTIVE LAB", lab ? [`[${lab.id}] ${oneLine(lab.title).slice(0, 120)} (${lab.scenarioType}, ${lab.runtime}, ${lab.status})`] : []),
  ].join("\n\n");

  if (text.length <= MAX_CHARS) return text;
  const cut = text.slice(0, MAX_CHARS - TRUNCATED.length - 1);
  return `${cut.slice(0, cut.lastIndexOf("\n"))}\n${TRUNCATED}`;
}
