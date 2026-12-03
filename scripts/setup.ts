// One-time (and re-runnable) local setup: passcode, secrets, database.
// Re-running replaces PASSCODE_HASH and SESSION_SECRET; other .env.local lines are kept.
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { stdin, stdout } from "node:process";
import readline from "node:readline/promises";
import { createDb } from "../src/server/db/client";
import { main as vendor } from "./vendor";
import { hashPasscode } from "../src/server/auth/passcode";

const ENV_FILE = ".env.local";
const DEFAULT_DB = "data/command-center.db";

async function askPasscode(): Promise<string> {
  // Non-interactive use (CI / scripted test setup).
  if (process.env.CC_PASSCODE) return process.env.CC_PASSCODE;
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    for (;;) {
      const a = await rl.question("Choose a passcode (min 8 chars): ");
      const b = await rl.question("Repeat passcode: ");
      if (a.length < 8) console.log("Too short.");
      else if (a !== b) console.log("Passcodes don't match.");
      else return a;
    }
  } finally {
    rl.close();
  }
}

function readEnv(): Map<string, string> {
  const env = new Map<string, string>();
  if (!fs.existsSync(ENV_FILE)) return env;
  for (const line of fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const i = line.indexOf("=");
    if (i > 0 && !line.startsWith("#")) env.set(line.slice(0, i).trim(), line.slice(i + 1).trim());
  }
  return env;
}

async function main() {
  const pass = await askPasscode();
  if (pass.length < 8) throw new Error("Passcode must be at least 8 characters.");

  const env = readEnv();
  env.set("PASSCODE_HASH", await hashPasscode(pass));
  // New secret on every run, so changing the passcode logs out old sessions.
  env.set("SESSION_SECRET", randomBytes(32).toString("base64url"));
  if (!env.get("DATABASE_PATH")) env.set("DATABASE_PATH", DEFAULT_DB);

  // Next.js expands $VAR in env files, so escape the $ in the scrypt hash.
  const lines = [...env].map(([k, v]) => `${k}=${k === "PASSCODE_HASH" ? v.replace(/(?<!\\)\$/g, "\\$") : v}`);
  fs.writeFileSync(ENV_FILE, lines.join("\n") + "\n");

  createDb(env.get("DATABASE_PATH")!);
  console.log(`Saved ${ENV_FILE} and migrated ${env.get("DATABASE_PATH")}.`);
  await vendor();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
