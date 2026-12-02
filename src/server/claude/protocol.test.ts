import { describe, expect, it } from "vitest";
import { extractSuggestions } from "./protocol";

const block = (items: unknown) => "```suggestions\n" + (typeof items === "string" ? items : JSON.stringify(items)) + "\n```";

const breakdown = {
  type: "goal.breakdown",
  payload: { goalId: "g1", tasks: [{ title: "A" }, { title: "B", estimateMin: 30 }, { title: "C", priority: 1 }] },
};

describe("extractSuggestions", () => {
  it("parses a valid block and strips it from prose", () => {
    const r = extractSuggestions(`Here you go.\n\n${block([breakdown])}`, "advice");
    expect(r.items).toHaveLength(1);
    expect(r.items[0].type).toBe("goal.breakdown");
    expect(r.prose).toBe("Here you go.");
    expect(r.invalid).toBe(0);
  });

  it("rejects an unknown type", () => {
    const r = extractSuggestions(block([{ type: "task.delete", payload: { id: "x" } }]), "advice");
    expect(r.items).toEqual([]);
    expect(r.invalid).toBe(1);
  });

  it("rejects malformed JSON", () => {
    const r = extractSuggestions(`Before.\n${block("[{type:")}`, "advice");
    expect(r.items).toEqual([]);
    expect(r.invalid).toBe(1);
    expect(r.prose).toContain("Before.");
  });

  it("drops one bad item and keeps the good one", () => {
    const r = extractSuggestions(
      block([{ type: "task.create", payload: { title: "Ok" } }, { type: "task.create", payload: {} }]),
      "advice",
    );
    expect(r.items).toHaveLength(1);
    expect(r.invalid).toBe(1);
  });

  it("research mode drops non-create types", () => {
    const r = extractSuggestions(block([{ type: "task.update", payload: { id: "t1", priority: 1 } }]), "research");
    expect(r.items).toEqual([]);
    expect(r.invalid).toBe(1);
  });

  it("rejects javascript: urls", () => {
    const r = extractSuggestions(
      block([{ type: "plan_item.create", payload: { kind: "skill", title: "X", url: "javascript:alert(1)" } }]),
      "advice",
    );
    expect(r.invalid).toBe(1);
  });

  it("keeps text after the block as prose", () => {
    const second = block([{ type: "task.create", payload: { title: "Second" } }]);
    const r = extractSuggestions(`Intro.\n${block([breakdown])}\nThanks!\n${second}`, "advice");
    expect(r.items).toHaveLength(1);
    expect(r.prose).toContain("Intro.");
    expect(r.prose).toContain("Thanks!");
    expect(r.prose).toContain("Second");
  });

  it("no block returns the whole text", () => {
    const r = extractSuggestions("Just advice.", "advice");
    expect(r).toEqual({ prose: "Just advice.", items: [], invalid: 0 });
  });

  it("experience.create takes the Resume module's date format", () => {
    const role = (startDate: string, endDate?: string | null) =>
      block([{ type: "experience.create", payload: { company: "Acme", role: "Engineer", startDate, endDate } }]);
    expect(extractSuggestions(role("2021-03-01", null), "advice").items).toHaveLength(1);
    expect(extractSuggestions(role("2021-03-01", "2023-06-01"), "advice").items).toHaveLength(1);
    expect(extractSuggestions(role("Mar 2021"), "advice").invalid).toBe(1);
    expect(extractSuggestions(role("2021-03"), "advice").invalid).toBe(1);
    expect(extractSuggestions(role("2021-03-01", "Present"), "advice").invalid).toBe(1);
  });

  it("task.update needs at least one change", () => {
    const r = extractSuggestions(block([{ type: "task.update", payload: { id: "t1" } }]), "advice");
    expect(r.invalid).toBe(1);
  });
});
