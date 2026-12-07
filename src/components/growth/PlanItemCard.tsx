"use client";

import { useTransition } from "react";
import type { PlanItem } from "@/server/db/schema";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { Button } from "@/components/ui/button";
import { deletePlanItemAction, updatePlanItemAction } from "@/server/growth/actions";
import { dueClass } from "@/lib/due";
import { cn } from "@/lib/utils";
import { DRAFT_BULLETS_PROMPT } from "@/lib/prompts";
import { useChat } from "@/components/chat/ChatProvider";
import { PlanItemForm } from "./PlanItemForm";

const STATUS_LABEL = { planned: "Planned", in_progress: "In progress", done: "Done" } as const;
const STATUS_CLASS = { planned: "text-text-muted", in_progress: "text-brand", done: "text-success" } as const;

export function PlanItemCard({ item, goals, today }: { item: PlanItem; goals: Option[]; today: string }) {
  const [pending, start] = useTransition();
  const { ask } = useChat();
  const goal = goals.find((g) => g.id === item.goalId);
  const done = item.status === "done";

  return (
    <article className={cn("hud-panel hud-lift space-y-2 p-4", pending && "opacity-60")}>
      <header className="flex flex-wrap items-start gap-2">
        <h2 className={cn("min-w-0 flex-1 font-medium", done && "text-text-muted")}>{item.title}</h2>
        <span className={cn("hud-pill", STATUS_CLASS[item.status])}>{STATUS_LABEL[item.status]}</span>
      </header>
      {item.description && <p className="text-sm text-text-muted">{item.description}</p>}
      <p className="space-x-2 text-xs text-text-muted">
        {item.targetDate && !done && <span className={dueClass(item.targetDate, today)}>Target {item.targetDate}</span>}
        {goal && <span>Goal: {goal.title}</span>}
        {item.url && (
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
            Link
          </a>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <select
          aria-label={`Status of "${item.title}"`}
          value={item.status}
          onChange={(e) => start(() => updatePlanItemAction(item.id, { status: e.target.value as PlanItem["status"] }))}
          className="h-8 rounded-md border border-input bg-surface-2 px-2 text-xs"
        >
          <option value="planned">Planned</option>
          <option value="in_progress">In progress</option>
          <option value="done">Done</option>
        </select>
        <PlanItemForm kind={item.kind} item={item} goals={goals} />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => confirm(`Delete "${item.title}"?`) && start(() => deletePlanItemAction(item.id))}
        >
          Delete
        </Button>
        {done && (
          <Button size="sm" variant="outline" onClick={() => ask(DRAFT_BULLETS_PROMPT(item), "advice")}>
            Draft resume bullet
          </Button>
        )}
      </div>
    </article>
  );
}
