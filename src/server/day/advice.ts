import { asc, desc, lte } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { projects, resumeBullets, workLog } from "@/server/db/schema";
import { finishedOn } from "@/server/tasks/day";
import { loggedByTask } from "@/server/tasks/log";
import { listTasks } from "@/server/tasks/service";
import type { AdviceFacts } from "@/lib/advice";
import { addDays, dayStartMs, isWeekend } from "@/lib/dates";
import { spanState } from "@/lib/span";
import { listNotes } from "./notes";

/** The first of the last `n` working days up to and including `today`. */
function workdaysStart(today: string, n: number): string {
  let day = today;
  for (let left = n; ; day = addDays(day, -1)) if (!isWeekend(day) && --left === 0) return day;
}

export function adviceFacts(db: Db, today: string): AdviceFacts {
  const all = listTasks(db);
  const logged = loggedByTask(db);
  const fortnight = { from: dayStartMs(addDays(today, -13)), to: dayStartMs(addDays(today, 1)) };
  const ratios = all.flatMap((t) => {
    const minutes = t.actualMin + (logged.get(t.id) ?? 0);
    return finishedOn(t, fortnight) && t.estimateMin && minutes ? [minutes / t.estimateMin] : [];
  });
  const open = all.filter((t) => t.status !== "done");
  const moved = open.filter((t) => t.scheduledFor && t.movedCount >= 3).map((t) => ({ title: t.title, times: t.movedCount }));
  const over = open.flatMap((t) => {
    const s = spanState(t, today);
    return s.kind === "over" && s.days >= 2 ? [{ title: t.title, days: s.days }] : [];
  });

  const work = db.select({ day: workLog.day, projectId: workLog.projectId }).from(workLog).where(lte(workLog.day, today)).orderBy(desc(workLog.day)).all();
  const owned = db.select().from(projects).orderBy(asc(projects.createdAt)).all();
  const personal = new Set(owned.filter((p) => p.isPersonal).map((p) => p.id));
  const start = workdaysStart(today, 5);
  // Weekends inside the window count: personal work often happens then.
  const busy = work.some((w) => w.day >= start && w.projectId && personal.has(w.projectId));
  const idlePersonal = busy ? [] : owned.filter((p) => p.isPersonal && p.status === "in_progress" && p.createdAt < dayStartMs(start)).map((p) => p.name);

  const notes = listNotes(db);
  const fifth = [...new Set(work.map((w) => w.day))][4];
  const noLearning = fifth !== undefined && !notes.some((n) => n.kind === "learning" && n.day >= fifth);

  const bullets = db.select({ projectId: resumeBullets.projectId, createdAt: resumeBullets.createdAt }).from(resumeBullets).all();
  const monthStart = addDays(today, -29);
  const unused = notes.filter(
    (n) =>
      n.kind === "result" &&
      n.projectId &&
      n.day >= monthStart &&
      n.day <= today &&
      !bullets.some((b) => b.projectId === n.projectId && b.createdAt > n.createdAt),
  );
  // By id, so two projects with one name stay apart.
  const unusedResults = [...new Map(unused.map((n) => [n.projectId, n.projectName!])).values()];

  return { ratios, moved, over, idlePersonal, noLearning, unusedResults };
}
