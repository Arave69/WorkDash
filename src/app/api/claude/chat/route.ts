import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { chatThreads } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { chatBodySchema, createThread, prepareChatText, sendMessage } from "@/server/chat/service";
import { todayKL } from "@/lib/dates";
import { recordShares } from "@/server/projects/share";

export async function POST(req: Request): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = chatBodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { text: question, threadId, model, effort, share } = parsed.data;
  const mode = share ? "advice" : parsed.data.mode;

  const db = getDb();
  if (threadId && !db.select({ id: chatThreads.id }).from(chatThreads).where(eq(chatThreads.id, threadId)).get()) {
    return Response.json({ error: "Thread not found" }, { status: 404 });
  }
  const prepared = prepareChatText(db, { text: question, share });
  if ("error" in prepared) return Response.json({ error: prepared.error }, { status: prepared.status });
  const { text } = prepared;
  // No await from build to record; one transaction so a deleted target leaves no orphan thread.
  let id: string;
  try {
    id = db.transaction(() => {
      const tid = threadId ?? createThread(db, question).id;
      if (prepared.share) recordShares(db, tid, prepared.share);
      return tid;
    });
  } catch (e) {
    if (!prepared.share) throw e;
    return Response.json({ error: "This is hidden from Claude." }, { status: 409 });
  }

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
          title: question,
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
