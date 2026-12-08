import { describe, expect, it } from "vitest";
import { timeAgo } from "./format";

const MIN = 60_000;

describe("timeAgo", () => {
  it("says just now under a minute, and for clock skew", () => {
    expect(timeAgo(59_000)).toBe("just now");
    expect(timeAgo(-5_000)).toBe("just now");
  });
  it("counts minutes, hours, then days", () => {
    expect(timeAgo(5 * MIN)).toBe("5m ago");
    expect(timeAgo(59 * MIN)).toBe("59m ago");
    expect(timeAgo(60 * MIN)).toBe("1h ago");
    expect(timeAgo(23 * 60 * MIN + 59 * MIN)).toBe("23h ago");
    expect(timeAgo(49 * 60 * MIN)).toBe("2d ago");
  });
});
