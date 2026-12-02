import { describe, expect, it } from "vitest";
import { hashPasscode, verifyPasscode } from "./passcode";
import { signSession, verifySession } from "./session";

const SECRET = "s".repeat(32);
const DAY = 24 * 3600 * 1000;

describe("passcode", () => {
  it("accepts the right passcode and rejects a wrong one", async () => {
    const h = await hashPasscode("correct horse");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPasscode("correct horse", h)).toBe(true);
    expect(await verifyPasscode("wrong", h)).toBe(false);
  });
  it("rejects a malformed stored hash", async () => {
    expect(await verifyPasscode("x", "garbage")).toBe(false);
  });
});

describe("session tokens", () => {
  it("verifies a fresh token", async () => {
    const t = await signSession(SECRET, 1_000);
    expect(await verifySession(t, SECRET, 2_000)).toBe(true);
  });
  it("rejects a token signed with another secret", async () => {
    const t = await signSession(SECRET, 1_000);
    expect(await verifySession(t, "x".repeat(32), 2_000)).toBe(false);
  });
  it("rejects a token whose expiry was edited", async () => {
    const t = await signSession(SECRET, 1_000);
    expect(await verifySession(t.replace(/^\d+/, "9999999999999"), SECRET, 2_000)).toBe(false);
  });
  it("rejects an expired token", async () => {
    const t = await signSession(SECRET, 1_000);
    expect(await verifySession(t, SECRET, 1_000 + 31 * DAY)).toBe(false);
  });
  it("rejects a missing token", async () => {
    expect(await verifySession(undefined, SECRET, 2_000)).toBe(false);
  });
});
