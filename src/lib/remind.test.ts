import { expect, it } from "vitest";
import { addKey, dayPrompt, parseKeys, promptKey, timeOr, type DayState, type DayTimes } from "./remind";

const D = "2026-12-07"; // Monday
const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);

const s: DayState = { today: D, planned: false, wrapped: false, worked: true, lastOpen: null };
const times = { plan: "09:00", wrap: "17:30" };
const ask = (hm: string, change: Partial<DayState> = {}, skipped: string[] = [], t: DayTimes = times) => {
  const p = dayPrompt({ ...s, ...change }, t, at(change.today ?? D, hm), skipped);
  return p && `${promptKey(p)}${p.notify ? "!" : ""}`;
};

it("asks for the plan in the morning and the wrap-up in the evening", () => {
  expect(ask("08:59")).toBeNull();
  expect(ask("09:00")).toBe(`plan:${D}!`);
  expect(ask("09:00", { planned: true })).toBeNull();
  expect(ask("17:30", { planned: true })).toBe(`wrap:${D}!`);
  expect(ask("17:30", { planned: true, worked: false })).toBeNull();
  expect(ask("17:30", { wrapped: true })).toBeNull();
  expect(ask("12:00", { today: "2026-12-12" })).toBeNull(); // Saturday
});

it("brings up the last open day once, without a notification", () => {
  const lastOpen = "2026-12-04";
  expect(ask("08:00", { lastOpen })).toBe("wrap:2026-12-04");
  expect(ask("09:00", { lastOpen })).toBe(`plan:${D}!`); // today comes first
  expect(ask("09:00", { lastOpen, planned: true })).toBe("wrap:2026-12-04");
  expect(ask("18:00", { lastOpen })).toBe(`wrap:${D}!`);
  expect(ask("18:00", { lastOpen, planned: true }, [`wrap:${D}`, "wrap:2026-12-04"])).toBeNull();
  expect(ask("08:00", { today: "2026-12-12", lastOpen })).toBe("wrap:2026-12-04");
});

it("does not ask for the plan once today's wrap-up was put off", () => {
  const skipped = [`wrap:${D}`];
  expect(ask("18:00", {}, skipped)).toBeNull();
  expect(ask("12:00", {}, skipped)).toBeNull();
  expect(ask("18:00", { lastOpen: "2026-12-04" }, skipped)).toBe("wrap:2026-12-04");
  expect(ask("09:00", {}, ["wrap:2026-12-04"])).toBe(`plan:${D}!`); // an earlier day says nothing about today
});

it("follows the switches, and drops a state from yesterday", () => {
  expect(ask("18:00", { lastOpen: "2026-12-04", planned: true }, [], { plan: "09:00", wrap: null })).toBeNull();
  expect(dayPrompt(s, times, at("2026-12-08", "09:30"), [])).toBeNull();
  expect(ask("18:00", {}, [], { plan: null, wrap: null })).toBeNull();
  expect(ask("18:00", {}, [], { plan: "09:00", wrap: null })).toBe(`plan:${D}!`);
});

it("reads a list of keys, and counts anything else as empty", () => {
  expect(parseKeys('["plan:2026-12-07"]')).toEqual(["plan:2026-12-07"]);
  for (const raw of [null, "", "{", "null", "3", '"plan"', "{}", '["a",1]', "[null]"]) expect(parseKeys(raw)).toEqual([]);
});

it("keeps the latest 20 keys, each once", () => {
  const twenty = Array.from({ length: 20 }, (_, i) => `k${i}`);
  expect(addKey(twenty, "new")).toEqual([...twenty.slice(1), "new"]);
  expect(addKey(["a", "b"], "a")).toEqual(["b", "a"]);
});

it("falls back to the default for a time that is not one", () => {
  expect(timeOr("07:05", "09:00")).toBe("07:05");
  for (const v of [null, "", "24:00", "9:00", "12:60", "12:00:00", "noon"]) expect(timeOr(v, "09:00")).toBe("09:00");
});
