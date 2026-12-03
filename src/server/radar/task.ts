import type { NewTaskInput } from "@/server/tasks/service";

/** The learning task made when the owner saves a radar item. Shared by the card applier and the Radar page. */
export function radarTaskInput(item: { title: string; url: string; summary?: string | null }): NewTaskInput {
  return { title: `Learn: ${item.title}`, notes: item.summary ? `${item.url}\n\n${item.summary}` : item.url, source: "radar" };
}
