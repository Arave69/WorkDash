import { describe, expect, it } from "vitest";
import { normalizeUrl } from "./url";

describe("normalizeUrl", () => {
  it.each([
    ["https://X.com/a/?utm_source=z#top", "https://x.com/a"],
    ["https://x.com/", "https://x.com/"],
    ["https://x.com/a?fbclid=1&id=7&utm_medium=m", "https://x.com/a?id=7"],
    ["https://x.com/a?gclid=9", "https://x.com/a"],
    ["https://x.com/a?q=a%20b", "https://x.com/a?q=a%20b"],
  ])("%s -> %s", (input, out) => {
    expect(normalizeUrl(input)).toBe(out);
  });
});
