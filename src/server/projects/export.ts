import { yearsLabel, type ProjectDetail } from "./service";

/** The owner's own copy, so the hide-from-Claude flag is ignored. Empty sections are left out. */
export function projectMarkdown(d: ProjectDetail, opts: { includeCode: boolean }): string {
  const { project: p } = d;
  const of = (kind: string) => d.entries.filter((e) => e.kind === kind);
  const out: string[] = [`# ${p.name}`];
  const head = [p.summary, p.context, yearsLabel(p)].filter(Boolean);
  if (head.length) out.push(head.join("\n"));
  const section = (title: string, lines: string[]) => {
    if (lines.length) out.push(`## ${title}\n\n${lines.join("\n")}`);
  };
  section("Stack", d.tags.length ? [d.tags.map((t) => t.name).join(", ")] : []);
  section("Problems and fixes", of("problem").map((e) => `- ${e.text}${e.solution ? `\n  Fix: ${e.solution}` : ""}`));
  section("What I learned", of("learning").map((e) => `- ${e.text}`));
  section("Outcomes", of("outcome").map((e) => `- ${e.text}`));
  section("Links", d.links.map((l) => `- [${l.label}](${l.url})`));
  section(
    "Code",
    d.snippets.map((s) => (opts.includeCode ? `### ${s.title}\n\n\`\`\`${s.language ?? ""}\n${s.code}\n\`\`\`` : `- ${s.title}`)),
  );
  return out.join("\n\n") + "\n";
}
