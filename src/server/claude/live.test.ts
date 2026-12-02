import { spawn } from "node:child_process";
import { describe, expect, it } from "vitest";
import { runClaude } from "./run";
import type { ClaudeMode } from "./protocol";

// Needs a logged-in claude CLI. Run: $env:CC_LIVE_CLAUDE=1; npx vitest run src/server/claude/live.test.ts
const live = describe.skipIf(process.env.CC_LIVE_CLAUDE !== "1");

/** Wrap spawn to capture the stream-json `system`/`init` event. */
function captureInit() {
  let init: { tools: string[]; mcp_servers: unknown[]; plugins?: unknown[] } | null = null;
  const spawnImpl = ((bin: string, args: string[], o: object) => {
    const c = spawn(bin, args, o as never);
    let buf = "";
    c.stdout!.on("data", (d) => {
      buf += d;
      for (const l of buf.split("\n")) {
        try {
          const m = JSON.parse(l);
          if (m.type === "system" && m.subtype === "init") init = m;
        } catch {}
      }
    });
    return c;
  }) as typeof spawn;
  return { spawnImpl, init: () => init };
}

const go = (mode: ClaudeMode, prompt: string) => {
  const cap = captureInit();
  return runClaude({ mode, systemPrompt: "Answer briefly.", prompt, onEvent: () => {}, spawnImpl: cap.spawnImpl }).then((done) => ({ done, init: cap.init()! }));
};

live("live claude isolation", () => {
  it("advice has no tools, MCP servers or user plugins", async () => {
    const { done, init } = await go("advice", "Which tools can you call? Answer NONE if none.");
    expect(done.isError).toBe(false);
    expect(init.tools).toEqual([]);
    expect(init.mcp_servers).toEqual([]);
    expect(JSON.stringify(init.plugins ?? [])).not.toMatch(/caveman|ponytail|superpowers/);
    expect(done.text).toContain("NONE");
  }, 200_000);

  it("research lists only web tools", async () => {
    const { done, init } = await go("research", "Say OK.");
    expect(done.isError).toBe(false);
    expect([...init.tools].sort()).toEqual(["WebFetch", "WebSearch"]);
  }, 200_000);
});
