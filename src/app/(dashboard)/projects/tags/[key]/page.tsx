import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, CodeIcon, TagIcon } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { HudPanel } from "@/components/ui/hud-panel";
import { getDb } from "@/server/db/client";
import { toolPage } from "@/server/projects/service";
import { getSnippet } from "@/server/projects/snippets";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { SnippetCard } from "@/components/projects/SnippetCard";

export default async function ToolPage({ params }: PageProps<"/projects/tags/[key]">) {
  const { key: raw } = await params;
  let key: string;
  try {
    key = decodeURIComponent(raw);
  } catch {
    notFound();
  }
  const db = getDb();
  const page = toolPage(db, key);
  if (!page) notFound();
  const { tag, projects, snippets, years } = page;
  const n = projects.length;

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <PageTitle icon={TagIcon}>{tag.name}</PageTitle>
        <p className="text-xs text-text-muted">
          {years ? `Used ${years}` : "Used"} in {n} {n === 1 ? "project" : "projects"}
        </p>
        <Link href="/projects" className="inline-flex items-center gap-1 text-xs text-brand hover:underline">
          <ArrowLeftIcon className="size-3" aria-hidden="true" />
          All projects
        </Link>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {projects.map((s) => (
          <ProjectCard key={s.project.id} s={s} />
        ))}
      </div>
      <HudPanel title="Code" icon={CodeIcon} tag={snippets.length} index={1}>
        {snippets.length ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {snippets.map((s) => {
              const d = getSnippet(db, s.id);
              return d && <SnippetCard key={s.id} s={d} />;
            })}
          </div>
        ) : (
          <p className="text-sm text-text-muted">No code saved with this tag yet.</p>
        )}
      </HudPanel>
    </div>
  );
}
