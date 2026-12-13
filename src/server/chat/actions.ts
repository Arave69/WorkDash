"use server";

import { getDb } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { suggestionSchema } from "@/server/claude/protocol";
import { idInput } from "@/server/tasks/schemas";
import { deleteThread, listMessages, listThreads } from "./service";
import { describeSuggestion } from "./describe";
import { buildLookup } from "./lookup";
import type { CardView, MessageView, ThreadSummary } from "./views";

export async function listThreadsAction(): Promise<ThreadSummary[]> {
  await requireSession();
  return listThreads(getDb()).map((t) => ({ id: t.id, title: t.title }));
}

export async function getThreadAction(threadId: string): Promise<MessageView[]> {
  await requireSession();
  const db = getDb();
  const msgs = listMessages(db, idInput.parse(threadId));
  const lookup = buildLookup(db);
  return msgs.map((m) => ({
    id: m.id,
    role: m.role,
    mode: m.mode,
    content: m.content,
    isError: m.isError,
    invalidCount: m.invalidCount,
    cards: m.suggestions.flatMap((s): CardView[] => {
      const parsed = suggestionSchema.safeParse(s.payload);
      if (!parsed.success) return [];
      return [{ id: s.id, status: s.status, error: s.error, ...describeSuggestion(parsed.data, lookup) }];
    }),
  }));
}

export async function deleteThreadAction(threadId: string): Promise<void> {
  await requireSession();
  deleteThread(getDb(), idInput.parse(threadId));
}
