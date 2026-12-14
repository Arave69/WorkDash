import Link from "next/link";
import type { SnippetSummary } from "@/server/projects/snippets";
import { CopyCodeButton } from "./CopyCodeButton";

export function SnippetCard({ s }: { s: SnippetSummary }) {
  const { snippet: sn, tags, projects } = s;
  return (
    <article className="hud-panel hud-lift space-y-2 p-4">
      <header className="flex flex-wrap items-start gap-2">
        <h2 className="min-w-0 flex-1 break-words font-medium">
          <Link href={`/projects/code/${sn.id}`} className="hover:text-brand">
            {sn.title}
          </Link>
        </h2>
        {sn.language && <span className="hud-pill text-xs">{sn.language}</span>}
      </header>
      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {tags.map((t) => (
            <li key={t.id}>
              <Link href={`/projects/tags/${encodeURIComponent(t.key)}`} className="hud-pill text-xs hover:text-brand">
                {t.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {sn.adaptNotes && (
        <p className="line-clamp-3 text-sm text-text-muted">
          <span className="font-medium text-text">How to adapt: </span>
          {sn.adaptNotes}
        </p>
      )}
      {projects.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-text-muted">
          Used in
          {projects.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="text-brand hover:underline">
              {p.name}
            </Link>
          ))}
        </p>
      )}
      <CopyCodeButton code={sn.code} />
    </article>
  );
}
