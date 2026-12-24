import { describe, expect, it } from "vitest";
import { extractJsonBlock, extractSuggestions } from "./protocol";
import { systemPrompt } from "./prompts";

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

  it.each([
    { type: "task.create", payload: { title: "X", scheduledFor: "9999-12-31" } },
    { type: "task.update", payload: { id: "t1", scheduledFor: "9999-12-31" } },
  ])("rejects a $type card with a day too far away", (card) => {
    const r = extractSuggestions(block([card]), "advice");
    expect(r.items).toEqual([]);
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

describe("extractJsonBlock", () => {
  it("extractJsonBlock finds a tagged block and leaves the rest as prose", () => {
    const r = extractJsonBlock('Intro.\n```suggestions\n[1]\n```\n```lab\n{"a":1}\n```\nOutro.', "lab");
    expect(r).toEqual({ prose: "Intro.\n```suggestions\n[1]\n```\n\nOutro.", json: { a: 1 }, found: true });
  });

  it("extractJsonBlock reports bad JSON", () => {
    const r = extractJsonBlock("Text.\n```lab\n{oops\n```", "lab");
    expect(r.found).toBe(true);
    expect(r.json).toBeUndefined();
    expect(r.error).toBeTruthy();
    expect(r.prose).toBe("Text.");
  });

  const fenced = '```lab\n{"brief_md":"Run:\\n```sql\\nSELECT 1\\n```\\nDone","n":1}\n```';

  it("extractJsonBlock handles code fences inside JSON strings", () => {
    const r = extractJsonBlock(fenced, "lab");
    expect(r.found).toBe(true);
    expect(r.error).toBeUndefined();
    expect((r.json as { brief_md: string }).brief_md).toContain("```sql");
  });

  it("extractJsonBlock prose excludes the whole block", () => {
    const r = extractJsonBlock(`Before.\n${fenced}\nAfter.`, "lab");
    expect(r.prose).toContain("Before.");
    expect(r.prose).toContain("After.");
    expect(r.prose).not.toContain("brief_md");
    expect(r.prose).not.toContain("```lab");
  });

  it("extractJsonBlock reports an error when no closing fence yields valid JSON", () => {
    const r = extractJsonBlock("```lab\n{oops\n```sql\nx\n```", "lab");
    expect(r.found).toBe(true);
    expect(r.json).toBeUndefined();
    expect(r.error).toBeTruthy();
  });

  it("no block is not found", () => {
    expect(extractJsonBlock(" Just text. ", "lab")).toEqual({ prose: "Just text.", json: undefined, found: false });
  });
});

describe("radar_item.save", () => {
  const save = (payload: unknown) => block([{ type: "radar_item.save", payload }]);

  it("research mode accepts radar_item.save", () => {
    const r = extractSuggestions(save({ title: "Claude 5", url: "https://anthropic.com/news" }), "research");
    expect(r.invalid).toBe(0);
    expect(r.items).toEqual([{ type: "radar_item.save", payload: { title: "Claude 5", url: "https://anthropic.com/news", category: "other" } }]);
  });

  it("radar_item.save rejects a javascript: url", () => {
    expect(extractSuggestions(save({ title: "X", url: "javascript:alert(1)" }), "research").invalid).toBe(1);
  });

  it("radar_item.save rejects an unknown category and an over-long summary", () => {
    expect(extractSuggestions(save({ title: "X", url: "https://x.com", category: "gossip" }), "research").invalid).toBe(1);
    expect(extractSuggestions(save({ title: "X", url: "https://x.com", summary: "s".repeat(1001) }), "research").invalid).toBe(1);
  });

  it("resume_bullet.create takes a labId", () => {
    const r = extractSuggestions(block([{ type: "resume_bullet.create", payload: { text: "Tuned a query", labId: "l1" } }]), "advice");
    expect(r.items[0]).toMatchObject({ payload: { labId: "l1" } });
  });
});

describe("project_entry.create", () => {
  const entry = (payload: unknown) => block([{ type: "project_entry.create", payload }]);

  it("parses a valid card in advice mode", () => {
    const r = extractSuggestions(entry({ projectId: "p1", kind: "problem", text: " Slow join ", solution: "Add index" }), "advice");
    expect(r.invalid).toBe(0);
    expect(r.items[0]).toEqual({ type: "project_entry.create", payload: { projectId: "p1", kind: "problem", text: "Slow join", solution: "Add index" } });
  });

  it("rejects a missing projectId, an unknown kind and empty text", () => {
    expect(extractSuggestions(entry({ kind: "outcome", text: "x" }), "advice").invalid).toBe(1);
    expect(extractSuggestions(entry({ projectId: "p1", kind: "idea", text: "x" }), "advice").invalid).toBe(1);
    expect(extractSuggestions(entry({ projectId: "p1", kind: "outcome", text: "  " }), "advice").invalid).toBe(1);
  });

  it("is discarded in research mode and not listed in the research prompt", () => {
    expect(extractSuggestions(entry({ projectId: "p1", kind: "outcome", text: "x" }), "research")).toMatchObject({ items: [], invalid: 1 });
    expect(systemPrompt("research", null)).not.toContain("project_entry.create");
    expect(systemPrompt("advice", null)).toContain("project_entry.create");
  });
});
