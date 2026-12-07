import { z } from "zod";
import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { chatThreads } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { createThread, sendMessage } from "@/server/chat/service";
import { todayKL } from "@/lib/dates";
import { CHAT_EFFORTS, CHAT_MODELS } from "@/lib/claudeOptions";

const bodySchema = z.object({
  mode: z.enum(["advice", "research"]),
  text: z.string().trim().min(1).max(40_000), // room for an imported resume (30k chars + prompt)
  threadId: z.string().optional(),
  model: z.enum(CHAT_MODELS).optional(),
  effort: z.enum(CHAT_EFFORTS).optional(),
});

export async function POST(req: Request): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { mode, text, threadId, model, effort } = parsed.data;

  const db = getDb();
  if (threadId && !db.select({ id: chatThreads.id }).from(chatThreads).where(eq(chatThreads.id, threadId)).get()) {
    return Response.json({ error: "Thread not found" }, { status: 404 });
  }
  const id = threadId ?? createThread(db, text).id;

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: string, data: unknown) => {
        if (!open) return;
        try {
          controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          open = false; // client went away
        }
      };
      send("thread", { id });
      try {
        const out = await sendMessage(db, {
          threadId: id,
          mode,
          text,
          model,
          effort,
          today: todayKL(),
          signal: req.signal,
          onEvent: (e) => {
            if (e.type === "text") send("delta", { text: e.delta });
            else if (e.type === "usage") send("usage", e.limits);
          },
        });
        send("done", out);
      } catch (e) {
        send("error", { message: e instanceof Error ? e.message : String(e) });
      }
      if (open) {
        open = false;
        try { controller.close(); } catch {}
      }
    },
    cancel() {},
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
