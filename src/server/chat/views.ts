import type { ChatMessage, SuggestionRow } from "@/server/db/schema";

/** Shapes the chat panel receives. Plain data, safe to send to the client. */
export type ThreadSummary = { id: string; title: string };
export type CardView = { id: string; status: SuggestionRow["status"]; error: string | null; title: string; lines: string[] };
export type MessageView = Pick<ChatMessage, "id" | "role" | "mode" | "content" | "isError" | "invalidCount"> & { cards: CardView[] };
