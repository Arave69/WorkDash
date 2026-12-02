"use client";

import { useTransition } from "react";
import type { Education } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { deleteEducationAction, saveEducationAction } from "@/server/resume/actions";
import { EntryDialog, type EntryField } from "./EntryDialog";

const fields = (e?: Education): EntryField[] => [
  { name: "qualification", label: "Qualification", required: true, value: e?.qualification },
  { name: "field", label: "Field of study", value: e?.field },
  { name: "institution", label: "Institution", required: true, value: e?.institution },
  { name: "startDate", label: "Start", type: "date", value: e?.startDate },
  { name: "endDate", label: "End", type: "date", value: e?.endDate },
];

const save = (id: string | null) => (v: Record<string, string | null>) =>
  saveEducationAction(id, {
    qualification: v.qualification ?? "",
    institution: v.institution ?? "",
    field: v.field,
    startDate: v.startDate,
    endDate: v.endDate,
  });

export function EducationSection({ items }: { items: Education[] }) {
  const [pending, start] = useTransition();
  return (
    <section aria-labelledby="edu" className={`space-y-3 ${pending ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between">
        <h2 id="edu" className="text-sm font-medium text-text-muted">
          Education
        </h2>
        <EntryDialog title="Add education" trigger="Add education" fields={fields()} onSave={save(null)} />
      </div>
      <ul className="space-y-2">
        {items.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-sm">
            <span className="min-w-0 flex-1">
              {e.qualification}
              {e.field && `, ${e.field}`} <span className="text-text-muted">— {e.institution}</span>
            </span>
            <EntryDialog title="Edit education" trigger="Edit" fields={fields(e)} onSave={save(e.id)} />
            <Button size="sm" variant="ghost" onClick={() => confirm("Delete this entry?") && start(() => deleteEducationAction(e.id))}>
              Delete
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
