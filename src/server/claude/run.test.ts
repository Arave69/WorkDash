import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { buildArgs, lastRunStatus, parseStreamLine, runClaude, type StreamEvent } from "./run";

const val = (a: string[], flag: string) => a[a.indexOf(flag) + 1];

describe("buildArgs", () => {
  it("advice has no tools and no allowedTools", () => {
    const a = buildArgs({ mode: "advice", systemPromptFile: "f.txt" });
    expect(val(a, "--tools")).toBe("");
    expect(a).toContain("--strict-mcp-config");
    expect(a).toContain("--setting-sources=");
    expect(a).not.toContain("--allowedTools");
    for (const t of ["Bash", "Edit", "Write", "Read"]) expect(a.join(" ")).not.toContain(t);
  });
  it("research allows only web tools", () => {
    const a = buildArgs({ mode: "research", systemPromptFile: "f.txt" });
    expect(val(a, "--tools")).toBe("WebSearch,WebFetch");
    expect(val(a, "--allowedTools")).toBe("WebSearch,WebFetch");
  });
  it("passes --resume only when given an id", () => {
    expect(buildArgs({ mode: "advice", systemPromptFile: "f" })).not.toContain("--resume");
    expect(buildArgs({ mode: "advice", systemPromptFile: "f", resumeId: null })).not.toContain("--resume");
    expect(val(buildArgs({ mode: "advice", systemPromptFile: "f", resumeId: "s9" }), "--resume")).toBe("s9");
  });
});

describe("parseStreamLine", () => {
  it("reads text deltas", () => {
    const l = JSON.stringify({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: "Hi" } } });
    expect(parseStreamLine(l)).toEqual({ type: "text", delta: "Hi" });
  });
  it("reads the final result", () => {
    const l = JSON.stringify({ type: "result", is_error: false, session_id: "s1", result: "Hi there" });
    expect(parseStreamLine(l)).toEqual({ type: "done", sessionId: "s1", text: "Hi there", isError: false });
  });
  it("reads an error result", () => {
    const l = JSON.stringify({ type: "result", is_error: true, session_id: "s1", result: "Not logged in" });
    expect(parseStreamLine(l)).toMatchObject({ isError: true, error: "Not logged in" });
  });
  it("ignores junk", () => {
    expect(parseStreamLine("not json")).toBeNull();
    expect(parseStreamLine('{"type":"system"}')).toBeNull();
  });
});

function fakeSpawn(script: (c: ReturnType<typeof makeChild>) => void) {
  const calls: { args: string[]; stdin: string }[] = [];
  const impl = ((_bin: string, args: string[]) => {
    const c = makeChild();
    const call = { args, stdin: "" };
    c.stdin.on("data", (d) => (call.stdin += d));
    calls.push(call);
    setImmediate(() => script(c));
    return c;
  }) as never;
  return { impl, calls };
}
function makeChild() {
  const c = new EventEmitter() as EventEmitter & { stdout: PassThrough; stderr: PassThrough; stdin: PassThrough; kill: () => void };
  c.stdout = new PassThrough();
  c.stderr = new PassThrough();
  c.stdin = new PassThrough();
  c.kill = () => {
    c.stdout.end();
    c.emit("close", null);
  };
  return c;
}
const run = (spawnImpl: never, extra = {}) => {
  const events: StreamEvent[] = [];
  return runClaude({ mode: "advice", systemPrompt: "sys", prompt: "hello", onEvent: (e) => events.push(e), spawnImpl, ...extra }).then((done) => ({ done, events }));
};

describe("runClaude", () => {
  it("streams text, resolves done, sends prompt on stdin", async () => {
    const { impl, calls } = fakeSpawn((c) => {
      c.stdout.write(JSON.stringify({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: "Hi" } } }) + "\n");
      c.stdout.write(JSON.stringify({ type: "result", is_error: false, session_id: "s1", result: "Hi" }) + "\n");
      c.stdout.end();
      c.emit("close", 0);
    });
    const { done, events } = await run(impl);
    expect(done).toEqual({ type: "done", sessionId: "s1", text: "Hi", isError: false });
    expect(events.map((e) => e.type)).toEqual(["text", "done"]);
    expect(calls[0].stdin).toBe("hello");
    expect(lastRunStatus().ok).toBe(true);
  });

  it("maps a non-zero exit to an error event", async () => {
    const { impl } = fakeSpawn((c) => {
      c.stderr.write("boom\n");
      c.stdout.end();
      setImmediate(() => c.emit("close", 1));
    });
    const { done } = await run(impl);
    expect(done.isError).toBe(true);
    expect(done.error).toContain("1");
    expect(done.error).toContain("boom");
    expect(lastRunStatus()).toMatchObject({ ok: false });
  });

  it("reports a missing binary without throwing", async () => {
    const { impl } = fakeSpawn((c) => c.emit("error", Object.assign(new Error("x"), { code: "ENOENT" })));
    const { done } = await run(impl);
    expect(done).toMatchObject({ isError: true, error: "claude CLI not found" });
  });

  it("kills on abort and reports Cancelled", async () => {
    const ac = new AbortController();
    const { impl } = fakeSpawn(() => ac.abort());
    const { done } = await run(impl, { signal: ac.signal });
    expect(done).toMatchObject({ isError: true, error: "Cancelled" });
  });
});
