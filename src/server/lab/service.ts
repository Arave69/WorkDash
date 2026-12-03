import { and, desc, eq, lt, ne, or } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { chatThreads, labs, resumeBullets, type Lab } from "@/server/db/schema";
import { extractJsonBlock } from "@/server/claude/protocol";
import { runClaude } from "@/server/claude/run";
import { LAB_REVIEW_PROMPT, LAB_SYSTEM_PROMPT } from "@/server/claude/prompts";
import { createThread, sendMessage } from "@/server/chat/service";
import { labBlockSchema, labRequestSchema, runtimeOf, type LabRequest } from "./schemas";

export async function generateLab(
  db: Db,
  input: LabRequest,
  opts: { signal?: AbortSignal; run?: typeof runClaude } = {},
): Promise<Lab> {
  const req = labRequestSchema.parse(input);
  const runtime = runtimeOf(req);
  const reply = await (opts.run ?? runClaude)({
    mode: "research",
    systemPrompt: LAB_SYSTEM_PROMPT({ ...req, runtime }),
    prompt: "Generate the lab now.",
    signal: opts.signal,
    timeoutMs: 300_000,
    onEvent: () => {},
  });
  if (reply.isError) throw new Error(reply.error ?? "Claude returned an error");

  const { json, found, error } = extractJsonBlock(reply.text, "lab");
  if (!found) throw new Error("No lab block in the reply");
  if (error) throw new Error(`Lab block is not valid JSON: ${error}`);
  const p = labBlockSchema.safeParse(json);
  if (!p.success) {
    const i = p.error.issues[0];
    throw new Error(`Lab block is invalid at ${i.path.join(".") || "(root)"}: ${i.message}`);
  }
  if (runtime === "sql" && !p.data.setup_code) throw new Error("Lab block is invalid at setup_code: required for SQL labs");

  return db
    .insert(labs)
    .values({
      scenarioType: req.scenarioType,
      cloud: req.cloud,
      difficulty: req.difficulty,
      runtime,
      title: p.data.title,
      briefMd: p.data.brief_md,
      setupCode: p.data.setup_code ?? null,
      hintsMd: p.data.hints_md ?? null,
      rubricMd: p.data.rubric_md,
    })
    .returning()
    .get();
}

export const getLab = (db: Db, id: string): Lab | undefined => db.select().from(labs).where(eq(labs.id, id)).get();

export const listLabs = (db: Db): Lab[] => db.select().from(labs).orderBy(desc(labs.createdAt), desc(labs.id)).all();

export function deleteLab(db: Db, id: string): void {
  db.transaction((tx) => {
    const lab = tx.select().from(labs).where(eq(labs.id, id)).get();
    if (!lab) return;
    tx.update(resumeBullets).set({ labId: null }).where(eq(resumeBullets.labId, id)).run();
    tx.delete(labs).where(eq(labs.id, id)).run();
    // messages and suggestions go via ON DELETE CASCADE
    if (lab.threadId) tx.delete(chatThreads).where(eq(chatThreads.id, lab.threadId)).run();
  });
}

/** Senior-engineer review in advice mode. Cards stay pending in the lab's thread until the owner accepts. */
const STALE_CLAIM_MS = 10 * 60_000; // review timeout is 5 minutes

export class LabBusyError extends Error {
  constructor() {
    super("A review is already running");
  }
}

export async function reviewLab(
  db: Db,
  opts: { labId: string; solution: string; resultSample: string; today: string; signal?: AbortSignal; run?: typeof runClaude },
): Promise<Lab> {
  const lab = getLab(db, opts.labId);
  if (!lab) throw new Error("Lab not found");
  // Atomic claim: only one caller can flip a lab to submitted. A claim older than STALE_CLAIM_MS (server died mid-review) is reclaimable.
  const now = Date.now();
  const claimed = db
    .update(labs)
    .set({ solution: opts.solution, resultSample: opts.resultSample, status: "submitted", updatedAt: now })
    .where(and(eq(labs.id, lab.id), or(ne(labs.status, "submitted"), lt(labs.updatedAt, now - STALE_CLAIM_MS))))
    .run();
  if (claimed.changes === 0) throw new LabBusyError();

  const title = `Lab: ${lab.title}`.slice(0, 60);
  let threadId = lab.threadId;
  try {
    threadId ??= createThread(db, title).id;
    db.update(labs).set({ threadId }).where(eq(labs.id, lab.id)).run();
    const { message } = await sendMessage(db, {
      threadId,
      mode: "advice",
      text: LAB_REVIEW_PROMPT(lab, opts.solution, opts.resultSample),
      today: opts.today,
      signal: opts.signal,
      onEvent: () => {},
      run: opts.run,
    });
    db.update(chatThreads).set({ title }).where(eq(chatThreads.id, threadId)).run(); // sendMessage renames a first message's thread
    if (message.isError) throw new Error(message.content);
    const now = Date.now();
    return db.update(labs).set({ feedbackMd: message.content, status: "reviewed", completedAt: now, updatedAt: now }).where(eq(labs.id, lab.id)).returning().get();
  } catch (e) {
    // Never leave the lab stuck: back to the status it had (a reviewed lab keeps its old feedback).
    db.update(labs).set({ status: lab.status, updatedAt: Date.now() }).where(eq(labs.id, lab.id)).run();
    if (threadId) db.update(chatThreads).set({ title }).where(eq(chatThreads.id, threadId)).run();
    throw e;
  }
}
