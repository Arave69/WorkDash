"use client";

import { useTransition } from "react";
import type { Experience, ResumeBullet } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { deleteExperienceAction, saveExperienceAction } from "@/server/resume/actions";
import { BulletList, type ExperienceOption } from "./BulletList";
import { EntryDialog, type EntryField } from "./EntryDialog";

const fields = (e?: Experience): EntryField[] => [
  { name: "role", label: "Role", required: true, value: e?.role },
  { name: "company", label: "Company", required: true, value: e?.company },
  { name: "location", label: "Location", value: e?.location },
  { name: "startDate", label: "Start", type: "date", required: true, value: e?.startDate },
  { name: "endDate", label: "End (blank = current)", type: "date", value: e?.endDate },
];

const save = (id: string | null) => (v: Record<string, string | null>) =>
  saveExperienceAction(id, {
    role: v.role ?? "",
    company: v.company ?? "",
    location: v.location,
    startDate: v.startDate ?? "",
    endDate: v.endDate,
  });

export function AddExperience() {
  return <EntryDialog title="Add role" trigger="Add role" fields={fields()} onSave={save(null)} />;
}

export function ExperienceSection({
  experience,
  bullets,
  options,
  projectNames,
}: {
  experience: Experience;
  bullets: ResumeBullet[];
  options: ExperienceOption[];
  projectNames: Record<string, string>;
}) {
  const [pending, start] = useTransition();
  return (
    <article className={`space-y-3 hud-panel p-4 ${pending ? "opacity-60" : ""}`}>
      <header className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">
            {experience.role} <span className="text-text-muted">— {experience.company}</span>
          </h3>
          <p className="text-xs text-text-muted">
            {experience.startDate} – {experience.endDate ?? "Present"}
            {experience.location && ` · ${experience.location}`}
          </p>
        </div>
        <EntryDialog title="Edit role" trigger="Edit" fields={fields(experience)} onSave={save(experience.id)} />
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            confirm(`Delete "${experience.role}"? Its bullets move to Unassigned drafts.`) &&
            start(() => deleteExperienceAction(experience.id))
          }
        >
          Delete
        </Button>
      </header>
      <BulletList experienceId={experience.id} bullets={bullets} experiences={options} projectNames={projectNames} />
    </article>
  );
}
