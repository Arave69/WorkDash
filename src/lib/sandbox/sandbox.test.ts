import { describe, expect, it } from "vitest";
import { DUCKDB_PREAMBLE, bootSql } from "./duckdb";
import { PY_LOCKDOWN, bootPython, cleanResult, lockdown, type LoadPyodide } from "./pyodide";
import { resultSample, toResult, type Result } from "./result";

describe("duckdb sandbox", () => {
  it("preamble disables external access before setup", () => {
    expect(DUCKDB_PREAMBLE[0]).toBe("SET enable_external_access = false");
    expect(DUCKDB_PREAMBLE.indexOf("SET lock_configuration = true")).toBeGreaterThan(0);
  });

  it("bootSql runs every preamble statement before the setup code", async () => {
    const ran: string[] = [];
    await bootSql({ query: async (s: string) => void ran.push(s) }, "CREATE TABLE t AS SELECT 1");
    expect(ran).toEqual([...DUCKDB_PREAMBLE, "CREATE TABLE t AS SELECT 1"]);
  });

  it("bootSql never runs setup when the preamble fails", async () => {
    const ran: string[] = [];
    const conn = {
      query: async (s: string) => {
        ran.push(s);
        throw new Error("nope");
      },
    };
    await expect(bootSql(conn, "SELECT 1")).rejects.toThrow("nope");
    expect(ran).toEqual([DUCKDB_PREAMBLE[0]]);
  });
});

describe("pyodide sandbox", () => {
  it("lockdown list covers every network-capable global", () => {
    for (const g of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "importScripts", "Worker", "BroadcastChannel"]) {
      expect(PY_LOCKDOWN).toContain(g);
    }
  });

  it("lockdown removes listed globals from the scope and its prototype chain", () => {
    const proto: Record<string, unknown> = { fetch: () => {} };
    const scope = Object.create(proto) as Record<string, unknown>;
    for (const g of PY_LOCKDOWN) scope[g] = () => {};
    scope.postMessage = () => {};
    lockdown(scope);
    for (const g of PY_LOCKDOWN) expect(g in scope).toBe(false);
    expect(typeof scope.postMessage).toBe("function");
  });

  it("lockdown fails closed when a global cannot be removed", () => {
    const scope = {};
    Object.defineProperty(scope, "fetch", { value: () => {}, configurable: false });
    expect(() => lockdown(scope)).toThrow();
  });

  it("bootPython locks the scope down after loading pandas and before setup code", async () => {
    const scope: Record<string, unknown> = Object.fromEntries(PY_LOCKDOWN.map((g) => [g, () => {}]));
    const log: string[] = [];
    const py = {
      loadPackage: async (names: string[]) => void log.push(`loadPackage:${names.join(",")}:fetch=${"fetch" in scope}`),
      runPythonAsync: async (code: string) => void log.push(code === "SETUP" ? `setup:fetch=${"fetch" in scope}:ws=${"WebSocket" in scope}` : "helpers"),
      setStdout: () => {},
    };
    const load = (async (opts: { indexURL: string }) => {
      log.push(`load:${opts.indexURL}`);
      return py;
    }) as unknown as LoadPyodide;
    await bootPython(scope, load, "SETUP", () => {});
    expect(log[0]).toBe("load:/vendor/pyodide/");
    expect(log).toContain("loadPackage:pandas:fetch=true");
    expect(log.at(-1)).toBe("setup:fetch=false:ws=false");
  });

  it("bootPython runs no setup when lockdown fails", async () => {
    const scope = {};
    Object.defineProperty(scope, "fetch", { value: () => {}, configurable: false });
    let setupRan = false;
    const py = {
      loadPackage: async () => {},
      runPythonAsync: async (code: string) => void (code === "SETUP" && (setupRan = true)),
      setStdout: () => {},
    };
    const load = (async () => py) as unknown as LoadPyodide;
    await expect(bootPython(scope, load, "SETUP", () => {})).rejects.toThrow();
    expect(setupRan).toBe(false);
  });
});

describe("results", () => {
  it("toResult caps rows at 200 and marks truncated", () => {
    const rows = Array.from({ length: 250 }, (_, i) => [i]);
    const r = toResult(["n"], rows);
    expect(r.rows).toHaveLength(200);
    expect(r.truncated).toBe(true);
    expect(toResult(["n"], rows.slice(0, 200)).truncated).toBe(false);
  });

  it("resultSample stays under maxChars", () => {
    const r: Result = { ...toResult(["a", "b"], Array.from({ length: 200 }, (_, i) => [i, "x".repeat(50)])), stdout: "hello" };
    const s = resultSample(r, 500);
    expect(s.length).toBeLessThanOrEqual(500);
    expect(s).toContain("a | b");
    expect(resultSample({ columns: [], rows: [], truncated: false, error: "boom" })).toContain("boom");
  });
});

describe("worker containment", () => {
  it("sandbox workers get a CSP with no eval and no off-site connections", async () => {
    const { default: config } = await import("../../../next.config");
    const rules = (await config.headers!()).filter((h) => h.has?.some((c) => c.type === "header" && c.key === "sec-fetch-dest" && c.value === "worker"));
    expect(rules.map((r) => r.source)).toContain("/:path*");
    const csp = rules[0].headers.find((h) => h.key === "Content-Security-Policy")!.value;
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain(" 'unsafe-eval'");
    expect(csp).not.toMatch(/\*|https?:/);
  });

  it("cleanResult keeps only well-shaped data from the worker", () => {
    expect(cleanResult({ columns: [1, "b"], rows: [[1], "x", null, [2]], truncated: "yes", stdout: 5, error: "e", extra: 1 })).toEqual({
      columns: ["1", "b"],
      rows: [[1], [2]],
      truncated: false,
      stdout: undefined,
      error: "e",
    });
    expect(cleanResult(null)).toEqual({ columns: [], rows: [], truncated: false, stdout: undefined, error: undefined });
  });
});
