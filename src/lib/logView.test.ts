import { expect, it } from "vitest";
import { parseLogQuery } from "./logView";

const today = "2026-12-28"; // Monday
const parse = (sp: Record<string, string | string[] | undefined>) => parseLogQuery(sp, today);

it("shows this week when nothing is given", () => {
  expect(parse({})).toEqual({ view: "week", day: today, q: "", from: today, to: "2027-01-03", before: "2026-12-27", after: null });
});

it("falls back on a view or day that is not valid, repeated ones included", () => {
  for (const day of ["", "soon", "2026-02-31", "2026-12-29", "1999-12-31", ["2026-12-01", "2026-12-02"]]) {
    expect(parse({ view: "year", day }), String(day)).toEqual(parse({}));
  }
  expect(parse({ view: ["month", "month"], q: ["a", "b"] })).toEqual(parse({}));
});

it("links to the ranges around a week over a year change", () => {
  expect(parse({ day: "2025-12-31" })).toMatchObject({ from: "2025-12-29", to: "2026-01-04", before: "2025-12-28", after: "2026-01-05" });
});

it("takes a month from its first day to its last", () => {
  expect(parse({ view: "month", day: "2026-02-10" })).toMatchObject({ view: "month", from: "2026-02-01", to: "2026-02-28", before: "2026-01-31", after: "2026-03-01" });
  expect(parse({ view: "month", day: "2024-02-29" })).toMatchObject({ to: "2024-02-29", after: "2024-03-01" });
  expect(parse({ view: "month", day: "2026-11-30" })).toMatchObject({ after: "2026-12-01" });
  expect(parse({ view: "month" })).toMatchObject({ from: "2026-12-01", to: "2026-12-31", after: null });
});

it("links to a range that starts today", () => {
  expect(parse({ day: "2026-12-27" }).after).toBe(today);
});

it("trims the search text", () => {
  expect(parse({ q: "  etl  " }).q).toBe("etl");
});
