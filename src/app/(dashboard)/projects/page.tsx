import Link from "next/link";
import { FolderKanbanIcon, XIcon } from "lucide-react";
import { navTabCls } from "@/lib/navTab";
import { PillNav } from "@/components/ui/pill-nav";
import { PageTitle } from "@/components/ui/page-title";
import { getDb } from "@/server/db/client";
import { linkOptions } from "@/server/options";
import { listProjects } from "@/server/projects/service";
import { PROJECT_STATUSES, STATUS_LABEL } from "@/server/projects/schemas";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { ProjectSearch } from "@/components/projects/ProjectSearch";

/** Tab display order (spec): Current / Done / Planned. */
const TAB_ORDER = ["in_progress", "done", "planned"] as const;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const sp = await searchParams;
  const status = PROJECT_STATUSES.find((s) => s === first(sp.status)) ?? "in_progress";
  const q = first(sp.q).trim();
  const tag = first(sp.tag);
  const db = getDb();
  const { goals } = linkOptions(db);
  const filter = { q, tagKey: tag || undefined };
  const items = listProjects(db, { status, ...filter });
  const href = (s: string, withTag: boolean) =>
    `/projects?${new URLSearchParams({ status: s, ...(q && { q }), ...(withTag && tag && { tag }) })}`;
  const tagName = items[0]?.tags.find((t) => t.key === tag)?.name ?? tag;

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <PageTitle icon={FolderKanbanIcon}>Projects</PageTitle>
          <ProjectForm goals={goals} />
        </div>
        <PillNav label="Status">
          {TAB_ORDER.map((s) => (
            <Link key={s} href={href(s, true)} aria-current={status === s ? "page" : undefined} className={navTabCls(status === s)}>
              {STATUS_LABEL[s]} ({s === status ? items.length : listProjects(db, { status: s, ...filter }).length})
            </Link>
          ))}
        </PillNav>
        <ProjectSearch status={status} q={q} tag={tag || undefined} />
        {tag && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
            Tag:
            <span className="hud-pill">{tagName}</span>
            <Link href={href(status, false)} className="inline-flex items-center gap-1 text-brand hover:underline">
              <XIcon className="size-3" aria-hidden="true" />
              Clear tag filter
            </Link>
          </p>
        )}
      </div>
      {!items.length && (
        <p className="hud-strip py-6 text-center text-sm text-text-muted">
          {q ? `Nothing matches “${q}”.` : `No ${STATUS_LABEL[status].toLowerCase()} projects yet.`}
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((s) => (
          <ProjectCard key={s.project.id} s={s} />
        ))}
      </div>
    </div>
  );
}
