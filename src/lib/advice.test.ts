import { expect, it } from "vitest";
import { adviceFor, type AdviceFacts } from "./advice";

const none: AdviceFacts = { ratios: [], moved: [], over: [], idlePersonal: [], noLearning: false, unusedResults: [] };
const count = (f: Partial<AdviceFacts>) => adviceFor({ ...none, ...f }).length;

it("speaks up at each limit and not below it", () => {
  expect(count({})).toBe(0);
  expect(count({ ratios: [1, 1, 1.3, 2, 2] })).toBe(1);
  expect(count({ ratios: [1, 1, 1.29, 2, 2] })).toBe(0);
  expect(count({ ratios: [2, 2, 2, 2] })).toBe(0);
  expect(count({ ratios: [1, 1, 1.25, 1.5, 2, 2] })).toBe(1);
});
it("gives at most three, in order, about the worst case", () => {
  const all = adviceFor({ ratios: [2, 2, 2, 2, 2], moved: [{ title: "A", times: 3 }, { title: "B", times: 5 }], over: [{ title: "C", days: 2 }], idlePersonal: ["P"], noLearning: true, unusedResults: ["Q"] });
  expect(all.map((a) => a.fact)).toEqual([
    "Half of your last 5 estimated tasks took at least 2 times their estimate.",
    "“B” has moved to a later day 5 times.",
    "“C” is 2 days over.",
  ]);
  expect(all[0].action).toBe("Add about 100% to your next estimates.");
});
it("says the other three rules about the first name", () => {
  expect(adviceFor({ ...none, idlePersonal: ["P", "P2"], noLearning: true, unusedResults: ["Q", "Q2"] })).toEqual([
    { fact: "No time on a personal project in the last 5 working days.", action: "Plan one short session on “P”." },
    { fact: "No learning noted on the last 5 days you worked.", action: "Write down one thing you found out, even a small one." },
    { fact: "“Q” has a result that is not on your resume.", action: "Add it from the project page." },
  ]);
});
it("shows the middle value rounded down to one decimal, with a matching percentage", () => {
  const line = (middle: number[]) => adviceFor({ ...none, ratios: [0, 0, ...middle, 9, 9] })[0];
  expect(line([1.5])).toEqual({
    fact: "Half of your last 5 estimated tasks took at least 1.5 times their estimate.",
    action: "Add about 50% to your next estimates.",
  });
  // (1.2 + 1.4) / 2 is 1.2999999999999998.
  expect(line([1.2, 1.4])).toEqual({
    fact: "Half of your last 6 estimated tasks took at least 1.3 times their estimate.",
    action: "Add about 30% to your next estimates.",
  });
  expect(line([1.25, 1.5]).fact).toContain("at least 1.3 times");
});
