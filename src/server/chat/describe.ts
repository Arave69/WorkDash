import type { Suggestion } from "@/server/claude/protocol";
import type { PlanItem, Task } from "@/server/db/schema";
import { fmtMin } from "@/lib/format";
import { HORIZON_LABEL } from "@/lib/horizons";

/** Current values the card needs to show "before → after". Built server-side, passed to the client. */
export type Lookup = {
  tasks: Map<string, Pick<Task, "title" | "priority" | "status" | "scheduledFor" | "estimateMin" | "projectId">>;
  goals: Map<string, string>;
  planItems: Map<string, Pick<PlanItem, "title" | "status" | "targetDate">>;
  experiences: Map<string, string>;
  /** Every project: its name when visible to Claude, null when hidden. */
  projects: Map<string, string | null>;
};

const GONE = "(deleted item)";
const isHidden = (lookup: Lookup, projectId: string | null | undefined) => projectId != null && lookup.projects.get(projectId) === null;
function projectLine(lookup: Lookup, projectId: string | null | undefined): string {
  if (projectId == null) return "";
  const name = lookup.projects.get(projectId);
  return `Project: ${name === undefined ? "removed" : (name ?? "hidden from Claude")}`;
}
const STATUS: Record<string, string> = { todo: "To do", in_progress: "In progress", done: "Done", planned: "Planned" };
const label = (s: string | null | undefined) => (s ? (STATUS[s] ?? s) : "—");
const est = (m: number | null | undefined) => (m ? fmtMin(m) : "—");

function change<T>(name: string, before: T, after: T | undefined, show: (v: T) => string): string[] {
  return after === undefined ? [] : [`${name}: ${show(before)} → ${show(after)}`];
}

/** Plain-language summary of one suggestion for its Approval Card. Pure. */
export function describeSuggestion(s: Suggestion, lookup: Lookup): { title: string; lines: string[] } {
  switch (s.type) {
    case "task.create": {
      const p = s.payload;
      return {
        title: `Add task: ${p.title}`,
        lines: [
          p.priority ? `Priority P${p.priority}` : "",
          p.estimateMin ? `Estimate ${fmtMin(p.estimateMin)}` : "",
          p.scheduledFor ? `Scheduled ${p.scheduledFor}` : "",
          p.goalId ? `Goal: ${lookup.goals.get(p.goalId) ?? GONE}` : "",
          projectLine(lookup, p.projectId),
        ].filter(Boolean),
      };
    }
    case "task.update": {
      const p = s.payload;
      const t = lookup.tasks.get(p.id);
      return {
        title: isHidden(lookup, t?.projectId) ? "Update a task in a hidden project" : `Update task "${t?.title ?? GONE}"`,
        lines: [
          ...change("Priority", t?.priority ?? null, p.priority, (v) => (v ? `P${v}` : "—")),
          ...change("Status", t?.status ?? null, p.status, label),
          ...change("Scheduled", t?.scheduledFor ?? null, p.scheduledFor, (v) => v ?? "—"),
          ...change("Estimate", t?.estimateMin ?? null, p.estimateMin, est),
        ],
      };
    }
    case "goal.create": {
      const p = s.payload;
      return {
        title: `Add ${HORIZON_LABEL[p.horizon].toLowerCase()} goal: ${p.title}`,
        lines: [p.targetDate ? `Target ${p.targetDate}` : "", p.description ?? ""].filter(Boolean),
      };
    }
    case "goal.breakdown": {
      const p = s.payload;
      return {
        title: `Add ${p.tasks.length} task${p.tasks.length === 1 ? "" : "s"} to goal "${lookup.goals.get(p.goalId) ?? GONE}"`,
        lines: p.tasks.map((t) => [t.title, t.estimateMin ? fmtMin(t.estimateMin) : "", t.priority ? `P${t.priority}` : ""].filter(Boolean).join(" · ")),
      };
    }
    case "plan_item.create": {
      const p = s.payload;
      return {
        title: `Add ${p.kind}: ${p.title}`,
        lines: [p.targetDate ? `Target ${p.targetDate}` : "", p.url ?? "", p.description ?? ""].filter(Boolean),
      };
    }
    case "plan_item.update": {
      const p = s.payload;
      const item = lookup.planItems.get(p.id);
      return {
        title: `Update "${item?.title ?? GONE}"`,
        lines: [
          ...change("Status", item?.status ?? null, p.status, label),
          ...change("Target", item?.targetDate ?? null, p.targetDate, (v) => v ?? "—"),
        ],
      };
    }
    case "resume_bullet.create": {
      const p = s.payload;
      const under = p.experienceId ? (lookup.experiences.get(p.experienceId) ?? GONE) : "Unassigned drafts";
      return { title: "Add resume bullet (draft)", lines: [p.text, `Under: ${under}`, projectLine(lookup, p.projectId)].filter(Boolean) };
    }
    case "experience.create": {
      const p = s.payload;
      return {
        title: `Add role: ${p.role} at ${p.company}`,
        lines: [
          `${p.startDate} – ${p.endDate ?? "present"}${p.location ? ` · ${p.location}` : ""}`,
          ...(p.bullets ?? []).map((b) => `• ${b}`),
        ],
      };
    }
    case "project_entry.create": {
      const p = s.payload;
      if (!lookup.projects.has(p.projectId)) return { title: "Add an entry to a removed project", lines: [projectLine(lookup, p.projectId)] };
      if (isHidden(lookup, p.projectId)) return { title: "Add an entry to a hidden project", lines: [projectLine(lookup, p.projectId)] };
      const a = p.kind === "outcome" ? "an" : "a";
      return {
        title: `Add ${a} ${p.kind} to "${lookup.projects.get(p.projectId)}"`,
        lines: [p.text, p.kind === "problem" && p.solution ? `Fix: ${p.solution}` : "", projectLine(lookup, p.projectId)].filter(Boolean),
      };
    }
    case "radar_item.save": {
      const p = s.payload;
      return {
        title: `Save to radar: ${p.title}`,
        lines: [p.url, p.summary ?? "", `Also adds task "Learn: ${p.title}"`].filter(Boolean),
      };
    }
  }
}
