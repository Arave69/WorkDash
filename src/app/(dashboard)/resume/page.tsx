import { BriefcaseIcon, FileTextIcon, PencilLineIcon, SproutIcon } from "lucide-react";
import { inArray } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { projects } from "@/server/db/schema";
import { PageTitle } from "@/components/ui/page-title";
import { listPlanItems } from "@/server/growth/service";
import { getProfile, listBullets, listEducation, listExperiences, resumeAsText } from "@/server/resume/service";
import { ImportResume } from "@/components/resume/ImportResume";
import { ProfileForm } from "@/components/resume/ProfileForm";
import { AddExperience, ExperienceSection } from "@/components/resume/ExperienceSection";
import { EducationSection } from "@/components/resume/EducationSection";
import { BulletList } from "@/components/resume/BulletList";
import { CopyResume } from "@/components/resume/CopyResume";

export default function ResumePage() {
  const db = getDb();
  const experiences = listExperiences(db);
  const options = experiences.map((e) => ({ id: e.id, label: `${e.role} — ${e.company}` }));
  const bullets = [...experiences.flatMap((e) => listBullets(db, e.id)), ...listBullets(db, null)];
  const usedIds = [...new Set(bullets.flatMap((b) => (b.projectId ? [b.projectId] : [])))];
  const projectNames = Object.fromEntries(
    (usedIds.length ? db.select({ id: projects.id, name: projects.name }).from(projects).where(inArray(projects.id, usedIds)).all() : []).map((p) => [p.id, p.name]),
  );
  const done = listPlanItems(db).filter((p) => p.status === "done");
  const certs = done.filter((p) => p.kind === "certification");
  const skills = done.filter((p) => p.kind === "skill");

  return (
    <div className="max-w-4xl space-y-6">
      <div className="hud-strip flex flex-wrap items-center gap-2 p-3">
        <PageTitle icon={FileTextIcon} className="flex-1">
          Resume
        </PageTitle>
        <ImportResume />
        <CopyResume text={resumeAsText(db)} />
      </div>

      <ProfileForm profile={getProfile(db)} />

      <section aria-labelledby="exp" className="space-y-3">
        <div className="hud-strip flex items-center justify-between p-3">
          <h2 id="exp" className="hud-title">
            <BriefcaseIcon aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
            Experience
          </h2>
          <AddExperience />
        </div>
        {experiences.map((e) => (
          <ExperienceSection key={e.id} experience={e} bullets={listBullets(db, e.id)} options={options} projectNames={projectNames} />
        ))}
      </section>

      <section aria-labelledby="drafts" className="hud-strip space-y-3 p-4">
        <h2 id="drafts" className="hud-title">
          <PencilLineIcon aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          Unassigned drafts
        </h2>
        <div className="rounded-lg border border-dashed border-border p-4">
          <BulletList experienceId={null} bullets={listBullets(db, null)} experiences={options} projectNames={projectNames} />
        </div>
      </section>

      <EducationSection items={listEducation(db)} />

      <section aria-labelledby="from-growth" className="hud-strip space-y-2 p-4">
        <h2 id="from-growth" className="hud-title">
          <SproutIcon aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          From Growth (done items)
        </h2>
        <p className="text-sm">
          <span className="text-text-muted">Certifications: </span>
          {certs.length ? certs.map((c) => c.title).join(" · ") : "none yet"}
        </p>
        <p className="text-sm">
          <span className="text-text-muted">Skills: </span>
          {skills.length ? skills.map((s) => s.title).join(", ") : "none yet"}
        </p>
      </section>
    </div>
  );
}
