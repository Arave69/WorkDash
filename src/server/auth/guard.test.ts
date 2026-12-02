import { describe, expect, it } from "vitest";
import { checkRequest } from "./guard";

const base = { method: "GET", host: "localhost:3000", origin: null, pathname: "/", port: "3000" };

describe("checkRequest", () => {
  it("allows localhost", () => expect(checkRequest(base)).toBe("ok"));
  it("allows 127.0.0.1", () => expect(checkRequest({ ...base, host: "127.0.0.1:3000" })).toBe("ok"));
  it("blocks a foreign Host (DNS rebinding)", () => expect(checkRequest({ ...base, host: "evil.com" })).toBe("forbidden"));
  it("blocks a missing Host", () => expect(checkRequest({ ...base, host: null })).toBe("forbidden"));
  it("blocks a POST from another website", () =>
    expect(checkRequest({ ...base, method: "POST", origin: "https://evil.com" })).toBe("forbidden"));
  it("blocks a POST with no Origin", () => expect(checkRequest({ ...base, method: "POST", origin: null })).toBe("forbidden"));
  it("allows a same-origin POST", () =>
    expect(checkRequest({ ...base, method: "POST", origin: "http://localhost:3000" })).toBe("ok"));
  it("blocks a POST whose Origin uses another port", () =>
    expect(checkRequest({ ...base, method: "POST", origin: "http://localhost:4000" })).toBe("forbidden"));
});
