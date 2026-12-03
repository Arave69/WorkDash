import type { PlanItem } from "@/server/db/schema";

/** User message for Growth's "Draft resume bullet". Pure: safe to import in client code. */
export function DRAFT_BULLETS_PROMPT(item: Pick<PlanItem, "id" | "kind" | "title" | "description">): string {
  return [
    `I just completed this ${item.kind}: "${item.title}" (plan item id ${item.id}).`,
    item.description ? `Details: ${item.description}` : "",
    "Draft 2–3 impact-focused resume bullets for it: strong action verb + what I did + a metric or scale + the impact.",
    `Return each as a resume_bullet.create suggestion with planItemId "${item.id}". Don't invent numbers: where a metric is unknown, put a placeholder like [X%] for me to fill in.`,
  ]
    .filter(Boolean)
    .join("\n");
}
