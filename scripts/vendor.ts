// Copies DuckDB-Wasm + Pyodide runtimes into public/vendor/ so the lab runs offline.
// Only network use: pyodide wheels from jsDelivr (sha256-checked against the lock).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

type Pkg = { file_name: string; sha256: string; depends?: string[] };
type Lock = { packages: Record<string, Pkg> };

const CDN = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const DUCK = ["duckdb-mvp.wasm", "duckdb-eh.wasm", "duckdb-browser-mvp.worker.js", "duckdb-browser-eh.worker.js"];
// pyodide 314 ships pyodide.asm.mjs (no pyodide.asm.js)
const PYO = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];

export function packageClosure(lock: Lock, names: string[]): { file_name: string; sha256: string }[] {
  const seen = new Map<string, Pkg>();
  const visit = (n: string) => {
    if (seen.has(n)) return;
    const p = lock.packages[n];
    if (!p) throw new Error(`Unknown pyodide package: ${n}`);
    seen.set(n, p);
    (p.depends ?? []).forEach(visit);
  };
  names.forEach(visit);
  return [...seen.values()].map(({ file_name, sha256 }) => ({ file_name, sha256 }));
}

const sha = (f: string) => createHash("sha256").update(fs.readFileSync(f)).digest("hex");

function copyAll(srcDir: string, destDir: string, files: string[]) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const f of files) fs.copyFileSync(path.join(srcDir, f), path.join(destDir, f));
}

export async function main() {
  const nm = "node_modules";
  const out = "public/vendor";
  copyAll(`${nm}/@duckdb/duckdb-wasm/dist`, `${out}/duckdb`, DUCK);
  copyAll(`${nm}/pyodide`, `${out}/pyodide`, PYO);

  const lock = JSON.parse(fs.readFileSync(`${out}/pyodide/pyodide-lock.json`, "utf8")) as Lock;
  const wheels = packageClosure(lock, ["pandas"]);
  let downloaded = 0;
  for (const w of wheels) {
    const dest = path.join(out, "pyodide", w.file_name);
    if (fs.existsSync(dest) && sha(dest) === w.sha256) continue;
    const res = await fetch(CDN + w.file_name);
    if (!res.ok) throw new Error(`Download failed (${res.status}): ${w.file_name}`);
    const tmp = dest + ".part";
    fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
    if (sha(tmp) !== w.sha256) {
      fs.rmSync(tmp);
      throw new Error(`SHA-256 mismatch for ${w.file_name}; file deleted.`);
    }
    fs.renameSync(tmp, dest);
    downloaded++;
  }
  console.log(`vendor: ${wheels.length} wheels (${downloaded} downloaded, ${wheels.length - downloaded} skipped) -> ${out}/`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
