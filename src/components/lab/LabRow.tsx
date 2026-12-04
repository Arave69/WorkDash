"use client";

import { useTransition } from "react";
import Link from "next/link";
import type { Lab } from "@/server/db/schema";
import { deleteLabAction } from "@/server/lab/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SCENARIO_LABEL } from "./LabForm";

const STATUS_VARIANT = { active: "secondary", submitted: "outline", reviewed: "default" } as const;

export function LabRow({ lab }: { lab: Pick<Lab, "id" | "title" | "scenarioType" | "cloud" | "difficulty" | "status"> }) {
  const [pending, start] = useTransition();
  return (
    <li className={cn("flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 backdrop-blur-md", pending && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <Link href={`/lab/${lab.id}`} className="block truncate text-sm font-medium text-brand hover:underline">
          {lab.title}
        </Link>
        <p className="text-xs text-text-muted">
          {SCENARIO_LABEL[lab.scenarioType]} · {lab.cloud} · {lab.difficulty}
        </p>
      </div>
      <Badge variant={STATUS_VARIANT[lab.status]}>{lab.status}</Badge>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        aria-label={`Delete "${lab.title}"`}
        onClick={() => confirm(`Delete "${lab.title}"?`) && start(() => deleteLabAction(lab.id))}
      >
        Delete
      </Button>
    </li>
  );
}
