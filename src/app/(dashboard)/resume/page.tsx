import { getDb } from "@/server/db/client";
import { listPlanItems } from "@/server/growth/service";
import { getProfile, listBullets, listEducation, listExperiences, resumeAsText } from "@/server/resume/service";
import { Button } from "@/components/ui/button";
import { ProfileForm } from "@/components/resume/ProfileForm";
import { AddExperience, ExperienceSection } from "@/components/resume/ExperienceSection";
import { EducationSection } from "@/components/resume/EducationSection";
import { BulletList } from "@/components/resume/BulletList";
import { CopyResume } from "@/components/resume/CopyResume";

export default function ResumePage() {
  const db = getDb();
  const experiences = listExperiences(db);
  const options = experiences.map((e) => ({ id: e.id, label: `${e.role} — ${e.company}` }));
  const done = listPlanItems(db).filter((p) => p.status === "done");
  const certs = done.filter((p) => p.kind === "certification");
  const skills = done.filter((p) => p.kind === "skill");

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-xl font-semibold">Resume</h1>
        <Button size="sm" variant="outline" disabled title="Arrives in Phase 2 with the Claude chat">
          Import resume (Phase 2)
        </Button>
        <CopyResume text={resumeAsText(db)} />
      </div>

      <ProfileForm profile={getProfile(db)} />

      <section aria-labelledby="exp" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="exp" className="text-sm font-medium text-text-muted">
            Experience
          </h2>
          <AddExperience />
        </div>
        {experiences.map((e) => (
          <ExperienceSection key={e.id} experience={e} bullets={listBullets(db, e.id)} options={options} />
        ))}
      </section>

      <section aria-labelledby="drafts" className="space-y-3">
        <h2 id="drafts" className="text-sm font-medium text-text-muted">
          Unassigned drafts
        </h2>
        <div className="rounded-lg border border-dashed border-border p-4">
          <BulletList experienceId={null} bullets={listBullets(db, null)} experiences={options} />
        </div>
      </section>

      <EducationSection items={listEducation(db)} />

      <section aria-labelledby="from-growth" className="space-y-2">
        <h2 id="from-growth" className="text-sm font-medium text-text-muted">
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
