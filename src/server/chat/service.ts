import { asc, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { chatMessages, chatThreads, suggestions, type ChatMessage, type ChatThread, type SuggestionRow } from "@/server/db/schema";
import { runClaude, type RunChoice, type StreamEvent } from "@/server/claude/run";
import { extractSuggestions, type ClaudeMode } from "@/server/claude/protocol";
import { buildContext } from "@/server/claude/context";
import { systemPrompt } from "@/server/claude/prompts";
import { z } from "zod";
import { CHAT_EFFORTS, CHAT_MODELS } from "@/lib/claudeOptions";
import { shareInput } from "@/server/projects/schemas";
import { buildShareMessage, type ShareMessage } from "@/server/projects/share";

export const chatBodySchema = z
  .object({
    mode: z.enum(["advice", "research"]),
    text: z.string().trim().min(1).max(40_000), // room for an imported resume (30k chars + prompt)
    threadId: z.string().optional(),
    model: z.enum(CHAT_MODELS).optional(),
    effort: z.enum(CHAT_EFFORTS).optional(),
    share: shareInput.optional(),
  })
  .refine((b) => !b.share || b.text.length <= 2_000, { message: "Question too long", path: ["text"] });

/** With a share, the server builds the text from the question; a hidden or missing target is refused. */
export function prepareChatText(
  db: Db,
  body: { text: string; share?: z.output<typeof shareInput> },
): { text: string; share: ShareMessage | null } | { error: string; status: number } {
  if (!body.share) return { text: body.text, share: null };
  const m = buildShareMessage(db, body.share, body.text);
  if (!m) return { error: "This is hidden from Claude.", status: 409 };
  return { text: m.text, share: m };
}

export function createThread(db: Db, title: string): ChatThread {
  return db.insert(chatThreads).values({ title: title.slice(0, 60) }).returning().get();
}

export const listThreads = (db: Db): ChatThread[] =>
  db.select().from(chatThreads).orderBy(desc(chatThreads.createdAt), desc(chatThreads.id)).all();

export function listMessages(db: Db, threadId: string): (ChatMessage & { suggestions: SuggestionRow[] })[] {
  const msgs = db.select().from(chatMessages).where(eq(chatMessages.threadId, threadId)).orderBy(asc(chatMessages.createdAt), asc(chatMessages.id)).all();
  if (!msgs.length) return [];
  const subs = db.select().from(suggestions).where(inArray(suggestions.messageId, msgs.map((m) => m.id))).orderBy(asc(suggestions.id)).all();
  return msgs.map((m) => ({ ...m, suggestions: subs.filter((s) => s.messageId === m.id) }));
}

export function deleteThread(db: Db, id: string): void {
  db.delete(chatThreads).where(eq(chatThreads.id, id)).run();
}

export async function sendMessage(
  db: Db,
  opts: RunChoice & {
    threadId: string;
    mode: ClaudeMode;
    text: string;
    /** Thread title for a first message; defaults to the text (a share must not put project content in it). */
    title?: string;
    today: string;
    signal?: AbortSignal;
    onEvent: (e: StreamEvent) => void;
    run?: typeof runClaude;
  },
): Promise<{ message: ChatMessage; suggestions: SuggestionRow[] }> {
  const { threadId, mode, text } = opts;
  const thread = db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).get();
  if (!thread) throw new Error("Thread not found");

  const isFirst = !db.select({ id: chatMessages.id }).from(chatMessages).where(eq(chatMessages.threadId, threadId)).get();
  db.insert(chatMessages).values({ threadId, role: "user", mode, content: text }).run();
  if (isFirst) db.update(chatThreads).set({ title: (opts.title ?? text).slice(0, 60) }).where(eq(chatThreads.id, threadId)).run();

  // Research never sees the private context or the advice session.
  const sessionCol = mode === "advice" ? "adviceSessionId" : "researchSessionId";
  const call = (resumeId: string | null) =>
    (opts.run ?? runClaude)({
      mode,
      systemPrompt: systemPrompt(mode, mode === "advice" ? buildContext(db, opts.today) : null),
      prompt: text,
      resumeId,
      model: opts.model,
      effort: opts.effort,
      signal: opts.signal,
      onEvent: opts.onEvent,
    });
  let result = await call(thread[sessionCol]);
  // Claude Code prunes old transcripts; start a fresh session instead of failing this thread forever.
  if (result.isError && thread[sessionCol] && /no conversation found/i.test(result.error ?? "")) {
    result = await call(null);
  }

  if (result.isError) {
    const message = db
      .insert(chatMessages)
      .values({ threadId, role: "assistant", mode, content: `Claude couldn't answer: ${result.error ?? "unknown error"}`, isError: true })
      .returning()
      .get();
    return { message, suggestions: [] };
  }

  const { prose, items, invalid } = extractSuggestions(result.text, mode);
  return db.transaction((tx) => {
    const message = tx.insert(chatMessages).values({ threadId, role: "assistant", mode, content: prose, invalidCount: invalid }).returning().get();
    const rows = items.map((item) => tx.insert(suggestions).values({ messageId: message.id, type: item.type, payload: item }).returning().get());
    if (result.sessionId) tx.update(chatThreads).set({ [sessionCol]: result.sessionId }).where(eq(chatThreads.id, threadId)).run();
    return { message, suggestions: rows };
  });
}
