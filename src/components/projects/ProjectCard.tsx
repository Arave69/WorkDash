import Link from "next/link";
import { EyeOffIcon } from "lucide-react";
import { STATUS_LABEL } from "@/server/projects/schemas";
import type { ProjectSummary } from "@/server/projects/service";

const STATUS_CLASS = { planned: "text-text-muted", in_progress: "text-brand", done: "text-success" } as const;

export function ProjectCard({ s }: { s: ProjectSummary }) {
  const { project: p, tags, years, match } = s;
  return (
    <article className="hud-panel hud-lift space-y-2 p-4">
      {/* Tag links below are siblings of this link, never nested in it. */}
      <Link href={`/projects/${p.id}`} className="block space-y-2 rounded-md">
        <header className="flex flex-wrap items-start gap-2">
          <h2 className="min-w-0 flex-1 break-words font-medium">{p.name}</h2>
          {p.hiddenFromClaude && (
            <span className="text-text-muted">
              <EyeOffIcon className="size-4" aria-hidden="true" />
              <span className="sr-only">Hidden from Claude</span>
            </span>
          )}
          {p.isPersonal && <span className="hud-pill text-text-muted">Personal</span>}
          <span className={`hud-pill ${STATUS_CLASS[p.status]}`}>{STATUS_LABEL[p.status]}</span>
        </header>
        {years && <p className="text-xs text-text-muted">{years}</p>}
        {p.summary && <p className="text-sm text-text-muted">{p.summary}</p>}
        {match && <p className="text-xs text-text-muted">{match}</p>}
      </Link>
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
    </article>
  );
}
