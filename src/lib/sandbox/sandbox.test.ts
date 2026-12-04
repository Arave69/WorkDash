import { describe, expect, it } from "vitest";
import { DUCKDB_PREAMBLE, bootSql } from "./duckdb";
import { PY_LOCKDOWN, bootPython, cleanResult, evalBlocked, forwardCrashes, lockdown, openPythonLab, type LoadPyodide } from "./pyodide";
import { resultSample, toResult, type Result } from "./result";
import { labSession, watchWorker, type Runner } from "./session";

const cspOn = () => true;

describe("duckdb sandbox", () => {
  it("preamble disables external access first, extension auto-install/load next, and locks last", () => {
    expect(DUCKDB_PREAMBLE[0]).toBe("SET enable_external_access = false");
    const lock = DUCKDB_PREAMBLE.indexOf("SET lock_configuration = true");
    expect(lock).toBe(DUCKDB_PREAMBLE.length - 1);
    for (const s of ["SET autoinstall_known_extensions = false", "SET autoload_known_extensions = false"]) {
      const i = DUCKDB_PREAMBLE.indexOf(s);
      expect(i).toBeGreaterThan(0);
      expect(i).toBeLessThan(lock);
    }
  });

  it("bootSql runs every preamble statement before the setup code", async () => {
    const ran: string[] = [];
    expect(await bootSql({ query: async (s: string) => void ran.push(s) }, "CREATE TABLE t AS SELECT 1")).toBeUndefined();
    expect(ran).toEqual([...DUCKDB_PREAMBLE, "CREATE TABLE t AS SELECT 1"]);
  });

  it("bootSql never runs setup when the preamble fails (preamble stays fatal)", async () => {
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

  it("setup failure still yields a runner and the preamble still ran", async () => {
    const ran: string[] = [];
    const conn = {
      query: async (s: string) => {
        ran.push(s);
        if (s === "BAD SETUP") throw new Error("syntax error");
      },
    };
    expect(await bootSql(conn, "BAD SETUP")).toBe("syntax error");
    expect(ran).toEqual([...DUCKDB_PREAMBLE, "BAD SETUP"]);
  });
});

const fakePy = (log: string[], scope: object, failSetup = false) => ({
  loadPackage: async (names: string[]) => void log.push(`loadPackage:${names.join(",")}:fetch=${"fetch" in scope}`),
  runPythonAsync: async (code: string) => {
    if (code !== "SETUP") return void log.push("helpers");
    log.push(`setup:fetch=${"fetch" in scope}:ws=${"WebSocket" in scope}`);
    if (failSetup) throw new Error("NameError: name 'pd' is not defined");
  },
  setStdout: () => {},
});
const loader = (py: unknown, log?: string[]) =>
  (async (opts: { indexURL: string }) => {
    log?.push(`load:${opts.indexURL}`);
    return py;
  }) as unknown as LoadPyodide;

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
    const { setupError } = await bootPython(scope, loader(fakePy(log, scope), log), "SETUP", () => {}, cspOn);
    expect(setupError).toBeUndefined();
    expect(log[0]).toBe("load:/vendor/pyodide/");
    expect(log).toContain("loadPackage:pandas:fetch=true");
    expect(log.at(-1)).toBe("setup:fetch=false:ws=false");
  });

  it("lockdown failure is still fatal: no setup runs", async () => {
    const scope = {};
    Object.defineProperty(scope, "fetch", { value: () => {}, configurable: false });
    const log: string[] = [];
    await expect(bootPython(scope, loader(fakePy(log, scope)), "SETUP", () => {}, cspOn)).rejects.toThrow("lockdown");
    expect(log.some((l) => l.startsWith("setup"))).toBe(false);
  });

  it("setup failure still yields a runner after lockdown", async () => {
    const scope: Record<string, unknown> = Object.fromEntries(PY_LOCKDOWN.map((g) => [g, () => {}]));
    const log: string[] = [];
    const py = fakePy(log, scope, true);
    const booted = await bootPython(scope, loader(py), "SETUP", () => {}, cspOn);
    expect(booted.py).toBe(py);
    expect(booted.setupError).toContain("NameError");
    expect(log.at(-1)).toBe("setup:fetch=false:ws=false");
  });

  it("CSP probe passing allows setup", async () => {
    const scope = {};
    const log: string[] = [];
    let probed = false;
    await bootPython(scope, loader(fakePy(log, scope)), "SETUP", () => {}, () => (probed = true));
    expect(probed).toBe(true);
    expect(log.some((l) => l.startsWith("setup"))).toBe(true);
  });

  it("missing CSP aborts before setup", async () => {
    const scope = {};
    const log: string[] = [];
    await expect(bootPython(scope, loader(fakePy(log, scope)), "SETUP", () => {}, () => false)).rejects.toThrow("Sandbox CSP missing");
    expect(log.some((l) => l.startsWith("setup"))).toBe(false);
  });

  it("the default CSP probe sees eval as allowed outside a locked-down worker", () => {
    expect(evalBlocked()).toBe(false); // Node allows eval, so a worker without CSP would fail closed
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

/** Stands in for a dedicated Worker: `reply` decides what the "worker" answers to each message. */
class FakeWorker extends EventTarget {
  onmessage: ((e: MessageEvent) => void) | null = null;
  terminated = false;
  constructor(private reply: (m: { type: string; id?: number }, w: FakeWorker) => void = () => {}) {
    super();
  }
  postMessage(m: { type: string; id?: number }) {
    this.reply(m, this);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
  fail(type: "error" | "messageerror", message = "") {
    this.dispatchEvent(Object.assign(new Event(type), { message }));
  }
}
const readyThenSilent = (m: { type: string }, w: FakeWorker) => m.type === "init" && w.emit({ type: "ready" });
const pythonLab = (w: FakeWorker) => openPythonLab(null, undefined, () => w as unknown as Worker);

describe("crashed sandbox workers", () => {
  it("a worker error event ends a pending Python run with a crash error", async () => {
    const w = new FakeWorker(readyThenSilent);
    const lab = await pythonLab(w);
    const pending = lab.run("df.head()");
    w.fail("error", "RuntimeError: table index is out of bounds");
    const r = await pending;
    expect(r.error).toMatch(/Python sandbox crashed: RuntimeError: table index is out of bounds\. Run again to restart it\./);
    expect(w.terminated).toBe(true);
    expect(lab.alive()).toBe(false);
  });

  it("a crash reported by the worker (fatal error or unhandled rejection) ends the pending run", async () => {
    const w = new FakeWorker(readyThenSilent);
    const lab = await pythonLab(w);
    const pending = lab.run("await pyodide_js.loadPackage('x')");
    w.emit({ type: "crashed", error: "Pyodide already fatally failed" });
    expect((await pending).error).toContain("crashed: Pyodide already fatally failed");
    expect(lab.alive()).toBe(false);
    expect((await lab.run("1")).error).toContain("crashed");
  });

  it("a messageerror ends the pending run", async () => {
    const w = new FakeWorker(readyThenSilent);
    const lab = await pythonLab(w);
    const pending = lab.run("x");
    w.fail("messageerror");
    expect((await pending).error).toContain("Python sandbox crashed");
  });

  it("a crash while booting rejects the open", async () => {
    const w = new FakeWorker((m, fw) => m.type === "init" && fw.fail("error", "boom"));
    await expect(pythonLab(w)).rejects.toThrow("Python sandbox crashed: boom");
  });

  it("watchWorker reports error and messageerror once (used for the DuckDB worker too)", () => {
    const w = new FakeWorker();
    const seen: string[] = [];
    watchWorker(w as unknown as Worker, "SQL", (msg) => seen.push(msg));
    w.fail("error", "wasm trap");
    w.fail("messageerror");
    expect(seen[0]).toBe("The SQL sandbox crashed: wasm trap. Run again to restart it.");
    expect(seen).toHaveLength(2);
  });

  it("forwardCrashes posts unhandled rejections and uncaught errors from inside the worker", () => {
    const scope = new EventTarget();
    const posted: unknown[] = [];
    forwardCrashes(scope, (m) => posted.push(m));
    scope.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new Error("table index is out of bounds") }));
    scope.dispatchEvent(Object.assign(new Event("error"), { message: "Uncaught TypeError" }));
    expect(posted).toEqual([
      { type: "crashed", error: "table index is out of bounds" },
      { type: "crashed", error: "Uncaught TypeError" },
    ]);
  });
});

const fakeRunner = (over: Partial<Runner> = {}): Runner => ({
  run: async () => toResult(["a"], [[1]]),
  close: () => {},
  alive: () => true,
  ...over,
});
const noHooks = { onStarting: () => {}, onRunning: () => {}, onSetupError: () => {} };

describe("lab session (workspace runner)", () => {
  it("reuses a live runner", async () => {
    let opens = 0;
    const s = labSession(async () => (opens++, fakeRunner()));
    await s.run("1", noHooks);
    await s.run("2", noHooks);
    expect(opens).toBe(1);
  });

  it("boots a fresh runner after the old one crashed", async () => {
    let opens = 0;
    let alive = true;
    const s = labSession(async () => {
      opens++;
      return fakeRunner({
        run: async () => ((alive = false), { columns: [], rows: [], truncated: false, error: "The Python sandbox crashed: x. Run again to restart it." }),
        alive: () => alive,
      });
    });
    expect((await s.run("crash", noHooks)).error).toContain("crashed");
    alive = true;
    await s.run("again", noHooks);
    expect(opens).toBe(2);
  });

  it("a failed start shows an error and the next run tries again", async () => {
    let opens = 0;
    const s = labSession(async () => {
      if (opens++ === 0) throw new Error("Sandbox CSP missing");
      return fakeRunner();
    });
    expect((await s.run("1", noHooks)).error).toBe("Could not start the lab: Sandbox CSP missing");
    expect((await s.run("1", noHooks)).rows).toEqual([[1]]);
  });

  it("reports a setup error once per start", async () => {
    const seen: string[] = [];
    const s = labSession(async () => fakeRunner({ setupError: "bad setup" }));
    const hooks = { ...noHooks, onSetupError: (m: string) => seen.push(m) };
    await s.run("1", hooks);
    await s.run("2", hooks);
    expect(seen).toEqual(["bad setup"]);
  });

  it("stop aborts the open runner and the next run starts fresh", async () => {
    let opens = 0;
    const signals: AbortSignal[] = [];
    const s = labSession(async (signal) => (opens++, signals.push(signal), fakeRunner()));
    await s.run("1", noHooks);
    s.stop();
    expect(signals[0].aborted).toBe(true);
    await s.run("2", noHooks);
    expect(opens).toBe(2);
  });
});
