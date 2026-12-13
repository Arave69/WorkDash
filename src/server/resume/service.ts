import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import {
  education,
  experiences,
  planItems,
  resumeBullets,
  resumeProfile,
  type Education,
  type Experience,
  type ResumeBullet,
  type ResumeProfile,
} from "@/server/db/schema";

export type ProfileInput = Partial<Pick<ResumeProfile, "fullName" | "headline" | "summary" | "location" | "links">>;
export type ExperienceInput = Pick<Experience, "company" | "role" | "startDate"> &
  Partial<Pick<Experience, "location" | "endDate">>;
export type EducationInput = Pick<Education, "institution" | "qualification"> &
  Partial<Pick<Education, "field" | "startDate" | "endDate">>;

// --- profile (single row) ---

export function getProfile(db: Db): ResumeProfile | null {
  return db.select().from(resumeProfile).get() ?? null;
}

export function upsertProfile(db: Db, input: ProfileInput): ResumeProfile {
  const existing = getProfile(db);
  if (existing) return db.update(resumeProfile).set(input).where(eq(resumeProfile.id, existing.id)).returning().get();
  return db.insert(resumeProfile).values(input).returning().get();
}

// --- experiences ---

export function createExperience(db: Db, input: ExperienceInput): Experience {
  return db.insert(experiences).values(input).returning().get();
}

export function updateExperience(db: Db, id: string, patch: Partial<ExperienceInput>): Experience {
  const e = db.update(experiences).set(patch).where(eq(experiences.id, id)).returning().get();
  if (!e) throw new Error(`Experience ${id} not found`);
  return e;
}

/** Its bullets are kept as unassigned drafts (FK ON DELETE SET NULL). */
export function deleteExperience(db: Db, id: string): void {
  db.delete(experiences).where(eq(experiences.id, id)).run();
}

/** Current role (no end date) first, then most recent start. */
export function listExperiences(db: Db): Experience[] {
  return db
    .select()
    .from(experiences)
    .orderBy(sql`${experiences.endDate} is not null`, desc(experiences.startDate))
    .all();
}

// --- education ---

export function createEducation(db: Db, input: EducationInput): Education {
  return db.insert(education).values(input).returning().get();
}

export function updateEducation(db: Db, id: string, patch: Partial<EducationInput>): Education {
  const e = db.update(education).set(patch).where(eq(education.id, id)).returning().get();
  if (!e) throw new Error(`Education ${id} not found`);
  return e;
}

export function deleteEducation(db: Db, id: string): void {
  db.delete(education).where(eq(education.id, id)).run();
}

export function listEducation(db: Db): Education[] {
  return db.select().from(education).orderBy(desc(education.startDate)).all();
}

// --- bullets ---

const inExperience = (experienceId: string | null) =>
  experienceId ? eq(resumeBullets.experienceId, experienceId) : isNull(resumeBullets.experienceId);

export function listBullets(db: Db, experienceId: string | null): ResumeBullet[] {
  return db
    .select()
    .from(resumeBullets)
    .where(inExperience(experienceId))
    .orderBy(asc(resumeBullets.sortOrder), asc(resumeBullets.createdAt))
    .all();
}

export function countBullets(db: Db): number {
  return db.select({ n: sql<number>`count(*)` }).from(resumeBullets).get()!.n;
}

export function createBullet(
  db: Db,
  input: { text: string; experienceId?: string | null; planItemId?: string | null; projectId?: string | null; labId?: string | null },
): ResumeBullet {
  const experienceId = input.experienceId ?? null;
  const { max } = db
    .select({ max: sql<number | null>`max(${resumeBullets.sortOrder})` })
    .from(resumeBullets)
    .where(inExperience(experienceId))
    .get()!;
  return db
    .insert(resumeBullets)
    .values({ ...input, experienceId, sortOrder: max == null ? 0 : max + 1 })
    .returning()
    .get();
}

export function updateBullet(
  db: Db,
  id: string,
  patch: Partial<Pick<ResumeBullet, "text" | "status" | "experienceId">>,
): ResumeBullet {
  const extra: Partial<ResumeBullet> = {};
  if (patch.experienceId !== undefined) {
    // Moving to another role: append at the end there.
    extra.sortOrder = listBullets(db, patch.experienceId).length;
  }
  const b = db.update(resumeBullets).set({ ...patch, ...extra }).where(eq(resumeBullets.id, id)).returning().get();
  if (!b) throw new Error(`Bullet ${id} not found`);
  return b;
}

export function deleteBullet(db: Db, id: string): void {
  db.delete(resumeBullets).where(eq(resumeBullets.id, id)).run();
}

/** Rewrite sortOrder to match `orderedIds`, which must be exactly this experience's bullets. */
export function reorderBullets(db: Db, experienceId: string | null, orderedIds: string[]): void {
  const current = new Set(listBullets(db, experienceId).map((b) => b.id));
  if (current.size !== orderedIds.length || !orderedIds.every((id) => current.has(id))) {
    throw new Error("Bullet list changed; reload and try again");
  }
  db.transaction((tx) => {
    orderedIds.forEach((id, i) => {
      tx.update(resumeBullets)
        .set({ sortOrder: i })
        .where(and(eq(resumeBullets.id, id), inExperience(experienceId)))
        .run();
    });
  });
}

// --- plain-text export ---

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthYear = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const span = (start: string | null, end: string | null) =>
  start ? ` (${monthYear(start)} – ${end ? monthYear(end) : "Present"})` : "";

function doneTitles(db: Db, kind: "skill" | "certification"): string[] {
  return db
    .select({ title: planItems.title })
    .from(planItems)
    .where(and(eq(planItems.kind, kind), eq(planItems.status, "done")))
    .orderBy(asc(planItems.completedAt), asc(planItems.createdAt))
    .all()
    .map((r) => r.title);
}

export function resumeAsText(db: Db): string {
  const sections: string[] = [];

  const p = getProfile(db);
  const head = [p?.fullName, p?.headline, p?.location, p?.summary].filter(Boolean);
  if (head.length) sections.push(head.join("\n"));

  const exp = listExperiences(db).map((e) => {
    const lines = [`${e.role} — ${e.company}${span(e.startDate, e.endDate)}`];
    for (const b of listBullets(db, e.id)) lines.push(`• ${b.text}`);
    return lines.join("\n");
  });
  if (exp.length) sections.push(["EXPERIENCE", ...exp].join("\n"));

  const edu = listEducation(db).map(
    (e) => `${e.qualification}${e.field ? `, ${e.field}` : ""} — ${e.institution}${span(e.startDate, e.endDate)}`,
  );
  if (edu.length) sections.push(["EDUCATION", ...edu].join("\n"));

  const certs = doneTitles(db, "certification");
  if (certs.length) sections.push(["CERTIFICATIONS", ...certs.map((c) => `• ${c}`)].join("\n"));

  const skills = doneTitles(db, "skill");
  if (skills.length) sections.push(`SKILLS\n${skills.join(", ")}`);

  return sections.join("\n\n");
}
