import { describe, expect, it } from "vitest";
import { proseParts } from "./Prose";

describe("proseParts", () => {
  it("clickable splits links", () => {
    expect(proseParts("see [a](https://a.b) ok", true)).toEqual([
      { text: "see " },
      { label: "a", href: "https://a.b" },
      { text: " ok" },
    ]);
  });
  it("advice keeps link text but no href", () => {
    const parts = proseParts("see [a](https://a.b) ok", false);
    expect(parts.some((p) => "href" in p)).toBe(false);
    expect(parts.map((p) => ("text" in p ? p.text : "")).join("")).toContain("a (https://a.b)");
  });
  it("ignores non-http links", () => {
    const parts = proseParts("[x](javascript:alert(1))", true);
    expect(parts).toEqual([{ text: "[x](javascript:alert(1))" }]);
  });
});
