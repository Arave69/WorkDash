import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { resumeBullets } from "@/server/db/schema";
import { createProject } from "@/server/projects/service";
import { createPlanItem, updatePlanItem } from "@/server/growth/service";
import { educationInput, experienceInput } from "./schemas";
import {
  countBullets,
  createBullet,
  createEducation,
  createExperience,
  deleteExperience,
  listBullets,
  listExperiences,
  reorderBullets,
  resumeAsText,
  upsertProfile,
} from "./service";

describe("resume service", () => {
  let db: Db;
  beforeEach(() => {
    db = createDb(":memory:");
  });

  it("createBullet stores projectId", () => {
    const p = createProject(db, { name: "Pipeline" });
    expect(createBullet(db, { text: "Shipped it", projectId: p.id }).projectId).toBe(p.id);
  });

  it("deleting an experience keeps its bullets as unassigned drafts", () => {
    const e = createExperience(db, { company: "Acme", role: "Engineer", startDate: "2024-01-01" });
    createBullet(db, { text: "Did a thing", experienceId: e.id });
    deleteExperience(db, e.id);
    expect(db.select().from(resumeBullets).all()).toMatchObject([{ text: "Did a thing", experienceId: null }]);
  });

  it("appends bullets in order within an experience", () => {
    const e = createExperience(db, { company: "Acme", role: "Engineer", startDate: "2024-01-01" });
    createBullet(db, { text: "one", experienceId: e.id });
    createBullet(db, { text: "two", experienceId: e.id });
    expect(listBullets(db, e.id).map((b) => [b.text, b.sortOrder])).toEqual([
      ["one", 0],
      ["two", 1],
    ]);
  });

  it("reorders bullets", () => {
    const e = createExperience(db, { company: "Acme", role: "Engineer", startDate: "2024-01-01" });
    const [b1, b2, b3] = ["a", "b", "c"].map((text) => createBullet(db, { text, experienceId: e.id }));
    reorderBullets(db, e.id, [b3.id, b1.id, b2.id]);
    expect(listBullets(db, e.id).map((b) => b.text)).toEqual(["c", "a", "b"]);
  });

  it("refuses to reorder bullets from another experience", () => {
    const e1 = createExperience(db, { company: "A", role: "R", startDate: "2024-01-01" });
    const e2 = createExperience(db, { company: "B", role: "R", startDate: "2023-01-01" });
    const mine = createBullet(db, { text: "mine", experienceId: e1.id });
    const other = createBullet(db, { text: "other", experienceId: e2.id });
    expect(() => reorderBullets(db, e1.id, [other.id, mine.id])).toThrow();
  });

  it("lists the current role first, then by start date descending", () => {
    createExperience(db, { company: "Old", role: "R", startDate: "2019-01-01", endDate: "2021-01-01" });
    createExperience(db, { company: "Now", role: "R", startDate: "2024-01-01" });
    createExperience(db, { company: "Mid", role: "R", startDate: "2021-02-01", endDate: "2023-12-01" });
    expect(listExperiences(db).map((e) => e.company)).toEqual(["Now", "Mid", "Old"]);
  });

  it("exports the resume as plain text", () => {
    upsertProfile(db, { fullName: "Ariff Example", headline: "Data Engineer" });
    const e = createExperience(db, { company: "Acme Sdn Bhd", role: "Data Engineer", startDate: "2024-01-15" });
    createBullet(db, { text: "Cut ETL runtime 40% by partitioning staging tables", experienceId: e.id });
    createBullet(db, { text: "Built a machine-health dashboard used by 3 plants", experienceId: e.id });
    createBullet(db, { text: "Unassigned draft is not exported" });
    const cert = createPlanItem(db, { kind: "certification", title: "AWS Certified Data Engineer – Associate" });
    updatePlanItem(db, cert.id, { status: "done" }, 1);
    createPlanItem(db, { kind: "certification", title: "Planned cert is not exported" });

    expect(resumeAsText(db)).toBe(
      `Ariff Example
Data Engineer

EXPERIENCE
Data Engineer — Acme Sdn Bhd (Jan 2024 – Present)
• Cut ETL runtime 40% by partitioning staging tables
• Built a machine-health dashboard used by 3 plants

CERTIFICATIONS
• AWS Certified Data Engineer – Associate`,
    );
  });

  it("exports skills and education sections when present", () => {
    for (const title of ["SQL", "Python"]) {
      const s = createPlanItem(db, { kind: "skill", title });
      updatePlanItem(db, s.id, { status: "done" }, 1);
    }
    createEducation(db, { institution: "UTM", qualification: "BEng", field: "Electrical", startDate: "2015-09-01", endDate: "2019-06-30" });
    expect(resumeAsText(db)).toBe(
      `EDUCATION
BEng, Electrical — UTM (Sep 2015 – Jun 2019)

SKILLS
SQL, Python`,
    );
  });

  it("upserts a single profile row", () => {
    upsertProfile(db, { fullName: "A" });
    upsertProfile(db, { fullName: "B", headline: "H" });
    expect(resumeAsText(db).startsWith("B\nH")).toBe(true);
  });

  it("countBullets counts assigned and unassigned bullets", () => {
    expect(countBullets(db)).toBe(0);
    const e = createExperience(db, { company: "Acme", role: "Engineer", startDate: "2024-01-01" });
    createBullet(db, { text: "A", experienceId: e.id });
    createBullet(db, { text: "B", experienceId: null });
    expect(countBullets(db)).toBe(2);
  });
});

it("jobs and studies may date from before 2000, but not from an impossible day", () => {
  const job = { company: "C", role: "R", startDate: "1995-01-01" };
  const study = { institution: "I", qualification: "Q" };
  expect(experienceInput.safeParse({ ...job, endDate: "1999-12-31" }).success).toBe(true);
  expect(educationInput.safeParse({ ...study, startDate: "1995-01-01", endDate: "1999-12-31" }).success).toBe(true);
  expect(educationInput.safeParse({ ...study, endDate: "2026-02-31" }).success).toBe(false);
});
