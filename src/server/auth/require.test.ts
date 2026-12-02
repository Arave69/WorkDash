import { beforeEach, describe, expect, it, vi } from "vitest";
import { signSession } from "./session";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined) }),
}));

const { requireSession } = await import("./require");

describe("requireSession", () => {
  beforeEach(() => {
    jar.clear();
    process.env.SESSION_SECRET = "s".repeat(32);
  });

  it("throws without a session cookie", async () => {
    await expect(requireSession()).rejects.toThrow("Unauthorized");
  });

  it("throws with a forged cookie", async () => {
    jar.set("cc_session", "9999999999999.forged");
    await expect(requireSession()).rejects.toThrow("Unauthorized");
  });

  it("passes with a valid cookie", async () => {
    jar.set("cc_session", await signSession("s".repeat(32), Date.now()));
    await expect(requireSession()).resolves.toBeUndefined();
  });
});
