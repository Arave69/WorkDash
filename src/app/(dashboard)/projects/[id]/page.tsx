import { notFound } from "next/navigation";
import { AlertTriangleIcon, BookOpenIcon, CheckSquareIcon, TrophyIcon } from "lucide-react";
import { HudPanel } from "@/components/ui/hud-panel";
import { getDb } from "@/server/db/client";
import { linkOptions } from "@/server/options";
import { getProject, isProjectVisible, yearsLabel } from "@/server/projects/service";
import { STATUS_LABEL } from "@/server/projects/schemas";
import { listExperiences } from "@/server/resume/service";
import { DRAFT_PROJECT_BULLETS_PROMPT } from "@/lib/prompts";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { TagEditor } from "@/components/projects/TagEditor";
import { LinkList } from "@/components/projects/LinkList";
import { HideSwitch } from "@/components/projects/HideSwitch";
import { StartFromDialog } from "@/components/projects/StartFromDialog";
import { ExportDialog } from "@/components/projects/ExportDialog";
import { DeleteProjectButton } from "@/components/projects/DeleteProjectButton";
import { EntryList } from "@/components/projects/EntryList";
import { DraftBulletsButton } from "@/components/projects/DraftBulletsButton";
import { TaskList } from "@/components/tasks/TaskList";
import { QuickAdd } from "@/components/tasks/QuickAdd";

const STATUS_CLASS = { planned: "text-text-muted", in_progress: "text-brand", done: "text-success" } as const;

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const db = getDb();
  const d = getProject(db, id);
  if (!d) notFound();
  const { project: p, entries, links, tags, tasks } = d;
  const options = linkOptions(db);
  const experiences = listExperiences(db).map((e) => ({ id: e.id, label: `${e.role}, ${e.company}` }));
  // Visibility gate: a hidden project's prompt is never built, so it cannot reach the client.
  const draftPrompt = isProjectVisible(p)
    ? DRAFT_PROJECT_BULLETS_PROMPT(
        p,
        entries.filter((e) => e.kind === "outcome").map((e) => e.text),
      )
    : null;
  const years = yearsLabel(p);

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <div className="flex flex-wrap items-start gap-2">
          <h1 className="min-w-0 flex-1 break-words text-lg font-semibold">{p.name}</h1>
          <span className={`hud-pill ${STATUS_CLASS[p.status]}`}>{STATUS_LABEL[p.status]}</span>
        </div>
        {(years || p.context) && <p className="text-xs text-text-muted">{[years, p.context].filter(Boolean).join(" · ")}</p>}
        {p.summary && <p className="text-sm text-text-muted">{p.summary}</p>}
        <TagEditor key={tags.map((t) => t.name).join("|")} projectId={p.id} tags={tags} />
        <LinkList projectId={p.id} links={links} />
        <div className="flex flex-wrap items-center gap-1">
          <HideSwitch project={p} />
          <ProjectForm project={p} goals={options.goals} />
          <StartFromDialog projectId={p.id} defaultName={p.name} />
          <ExportDialog projectId={p.id} projectName={p.name} />
          <DeleteProjectButton projectId={p.id} name={p.name} />
          {draftPrompt && <DraftBulletsButton prompt={draftPrompt} />}
        </div>
      </div>
      <HudPanel title="Problems → Fixes" icon={AlertTriangleIcon} index={1}>
        <EntryList projectId={p.id} kind="problem" entries={entries} />
      </HudPanel>
      <HudPanel title="What I learned" icon={BookOpenIcon} index={2}>
        <EntryList projectId={p.id} kind="learning" entries={entries} />
      </HudPanel>
      <HudPanel title="Outcomes" icon={TrophyIcon} index={3}>
        <EntryList projectId={p.id} kind="outcome" entries={entries} experiences={experiences} />
      </HudPanel>
      <HudPanel title="Tasks" icon={CheckSquareIcon} tag={tasks.length} index={4}>
        <div className="space-y-3">
          <QuickAdd scheduleToday={false} projectId={p.id} placeholder="Add a task to this project…" />
          <TaskList tasks={tasks} goals={options.goals} planItems={options.planItems} projects={options.projects} empty="No tasks for this project yet." />
        </div>
      </HudPanel>
    </div>
  );
}
