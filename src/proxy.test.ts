import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

const base = { headers: { host: "localhost:3000", origin: "http://localhost:3000" } };

describe("proxy", () => {
  it("redirects a page request without a session to /login", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/", base));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("lets a server-action POST through so requireSession can redirect it", async () => {
    const req = new NextRequest("http://localhost:3000/", {
      method: "POST",
      headers: { ...base.headers, "next-action": "abc123" },
    });
    const res = await proxy(req);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("returns 401 for an api request without a session", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/api/claude/status", base));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("serves the background image without a session so the login page can show it", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/local/citadel.jpg", base));
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("still redirects other /local/ files without a session", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/local/other.jpg", base));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("only exempts GET/HEAD for the background image", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/local/citadel.jpg", { ...base, method: "POST" }));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("still blocks the background image for a foreign Host", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/local/citadel.jpg", { headers: { host: "evil.com" } }));
    expect(res.status).toBe(403);
  });
});
