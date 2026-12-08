import type { PlanItem, Project } from "@/server/db/schema";

const bulletRules = (link: string) => [
  "Draft 2–3 impact-focused resume bullets for it: strong action verb + what I did + a metric or scale + the impact.",
  `Return each as a resume_bullet.create suggestion with ${link}. Don't invent numbers: where a metric is unknown, put a placeholder like [X%] for me to fill in.`,
];

/** User message for Growth's "Draft resume bullet". Pure: safe to import in client code. */
export function DRAFT_BULLETS_PROMPT(item: Pick<PlanItem, "id" | "kind" | "title" | "description">): string {
  return [
    `I just completed this ${item.kind}: "${item.title}" (plan item id ${item.id}).`,
    item.description ? `Details: ${item.description}` : "",
    ...bulletRules(`planItemId "${item.id}"`),
  ]
    .filter(Boolean)
    .join("\n");
}

/** User message for a project's "Draft resume bullets". Caller sends it only for a visible project. */
export function DRAFT_PROJECT_BULLETS_PROMPT(p: Pick<Project, "id" | "name" | "summary">, outcomes: string[]): string {
  return [
    `I worked on this project: "${p.name}" (project id ${p.id}).`,
    p.summary ? `Summary: ${p.summary}` : "",
    outcomes.length ? `Outcomes:\n${outcomes.map((o) => `- ${o}`).join("\n")}` : "",
    ...bulletRules(`projectId "${p.id}"`),
  ]
    .filter(Boolean)
    .join("\n");
}
