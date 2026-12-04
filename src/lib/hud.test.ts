import { describe, expect, it } from "vitest";
import { clampPct, easeOutCubic, ringDashOffset } from "./hud";

describe("clampPct", () => {
  it("clamps and rounds", () => {
    expect(clampPct(-5)).toBe(0); expect(clampPct(140)).toBe(100); expect(clampPct(62.4)).toBe(62);
  });
  it("treats NaN and Infinity as 0", () => { expect(clampPct(NaN)).toBe(0); expect(clampPct(Infinity)).toBe(0); });
});
describe("ringDashOffset", () => {
  it("is full circumference at 0% and 0 at 100%", () => {
    expect(ringDashOffset(0, 100)).toBe(100); expect(ringDashOffset(100, 100)).toBe(0);
  });
  it("never overdraws", () => { expect(ringDashOffset(150, 100)).toBe(0); expect(ringDashOffset(NaN, 100)).toBe(100); });
  it("is proportional", () => { expect(ringDashOffset(25, 200)).toBe(150); });
});
describe("easeOutCubic", () => {
  it("maps ends and midpoint", () => {
    expect(easeOutCubic(0)).toBe(0); expect(easeOutCubic(1)).toBe(1); expect(easeOutCubic(0.5)).toBe(0.875);
  });
  it("clamps t", () => { expect(easeOutCubic(2)).toBe(1); expect(easeOutCubic(-1)).toBe(0); });
});
