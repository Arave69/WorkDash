import { beforeEach, describe, expect, it, vi } from "vitest";
import { signSession } from "./session";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined) }),
}));
// Real redirect() throws a NEXT_REDIRECT error; mimic that to observe the target.
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

const { requireSession } = await import("./require");

describe("requireSession", () => {
  beforeEach(() => {
    jar.clear();
    process.env.SESSION_SECRET = "s".repeat(32);
  });

  it("redirects to /login without a session cookie", async () => {
    await expect(requireSession()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login with a forged cookie", async () => {
    jar.set("cc_session", "9999999999999.forged");
    await expect(requireSession()).rejects.toThrow("REDIRECT:/login");
  });

  it("passes with a valid cookie", async () => {
    jar.set("cc_session", await signSession("s".repeat(32), Date.now()));
    await expect(requireSession()).resolves.toBeUndefined();
  });
});
