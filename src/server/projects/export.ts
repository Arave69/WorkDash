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
  const linked = (kind: string) => of(kind).map((e) => `- ${e.text}${e.url ? ` (${e.url})` : ""}`);
  section("What I learned", linked("learning"));
  section("Outcomes", linked("outcome"));
  section("Links", d.links.map((l) => `- [${l.label}](${l.url})`));
  section(
    "Code",
    d.snippets.map((s) => {
      if (!opts.includeCode) return `- ${s.title}`;
      // Fence longer than any backtick run inside the code, so embedded fences cannot close it early.
      const fence = "`".repeat(Math.max(3, ...(s.code.match(/`+/g) ?? []).map((r) => r.length + 1)));
      return `### ${s.title}\n\n${fence}${s.language ?? ""}\n${s.code}\n${fence}`;
    }),
  );
  return out.join("\n\n") + "\n";
}
