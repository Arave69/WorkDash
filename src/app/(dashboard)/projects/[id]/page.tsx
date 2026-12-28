import { notFound } from "next/navigation";
import { AlertTriangleIcon, BookOpenIcon, CheckSquareIcon, CodeIcon, ImageIcon, TrophyIcon } from "lucide-react";
import { listScreenshots } from "@/server/projects/screenshots";
import { ProjectScreenshots } from "@/components/projects/ProjectScreenshots";
import { HudPanel } from "@/components/ui/hud-panel";
import { getDb } from "@/server/db/client";
import { linkOptions } from "@/server/options";
import { withDetails } from "@/server/tasks/view";
import { todayKL } from "@/lib/dates";
import { getProject, isProjectVisible, yearsLabel } from "@/server/projects/service";
import { sharedChats } from "@/server/projects/share";
import { listSnippets } from "@/server/projects/snippets";
import { ProjectSnippets } from "@/components/projects/ProjectSnippets";
import { STATUS_LABEL } from "@/server/projects/schemas";
import { listExperiences } from "@/server/resume/service";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { TagEditor } from "@/components/projects/TagEditor";
import { LinkList } from "@/components/projects/LinkList";
import { HideSwitch } from "@/components/projects/HideSwitch";
import { StartFromDialog } from "@/components/projects/StartFromDialog";
import { ExportDialog } from "@/components/projects/ExportDialog";
import { DeleteProjectButton } from "@/components/projects/DeleteProjectButton";
import { EntryList } from "@/components/projects/EntryList";
import { AskClaudeButton } from "@/components/projects/AskClaudeButton";
import { ProjectHelpers } from "@/components/projects/ProjectHelpers";
import { TaskList } from "@/components/tasks/TaskList";
import { QuickAdd } from "@/components/tasks/QuickAdd";

const STATUS_CLASS = { planned: "text-text-muted", in_progress: "text-brand", done: "text-success" } as const;

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const db = getDb();
  const d = getProject(db, id);
  if (!d) notFound();
  const { project: p, entries, links, tags, tasks, snippets } = d;
  const options = linkOptions(db);
  const experiences = listExperiences(db).map((e) => ({ id: e.id, label: `${e.role}, ${e.company}` }));
  const years = yearsLabel(p);
  const shots = listScreenshots(db, id).map((s) => ({ id: s.id, caption: s.caption }));

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <div className="flex flex-wrap items-start gap-2">
          <h1 className="min-w-0 flex-1 break-words text-lg font-semibold">{p.name}</h1>
          {p.isPersonal && <span className="hud-pill text-text-muted">Personal</span>}
          <span className={`hud-pill ${STATUS_CLASS[p.status]}`}>{STATUS_LABEL[p.status]}</span>
        </div>
        {(years || p.context) && <p className="text-xs text-text-muted">{[years, p.context].filter(Boolean).join(" · ")}</p>}
        {p.summary && <p className="text-sm text-text-muted">{p.summary}</p>}
        <TagEditor key={tags.map((t) => t.name).join("|")} target={{ kind: "project", id: p.id }} tags={tags} />
        <LinkList projectId={p.id} links={links} />
        <div className="flex flex-wrap items-center gap-1">
          <HideSwitch
            target={{ kind: "project", id: p.id, hidden: p.hiddenFromClaude }}
            chats={sharedChats(db, { projectId: p.id })}
            indexNote
          />
          <ProjectForm project={p} goals={options.goals} />
          <StartFromDialog projectId={p.id} defaultName={p.name} />
          <ExportDialog projectId={p.id} projectName={p.name} />
          <DeleteProjectButton projectId={p.id} name={p.name} hidden={p.hiddenFromClaude} hasTasks={tasks.length > 0} />
          {/* Ids and the visible flag only: the server builds the content and re-checks visibility. */}
          <AskClaudeButton target={{ kind: "project", id: p.id }} visible={isProjectVisible(p)} />
          <ProjectHelpers projectId={p.id} visible={isProjectVisible(p)} />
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
      <HudPanel title="Code used" icon={CodeIcon} tag={snippets.length} index={4}>
        <ProjectSnippets
          projectId={p.id}
          hidden={p.hiddenFromClaude}
          linked={snippets}
          options={listSnippets(db, {}).map((s) => ({ id: s.snippet.id, title: s.snippet.title }))}
        />
      </HudPanel>
      <HudPanel title="Tasks" icon={CheckSquareIcon} tag={tasks.length} index={5}>
        <div className="space-y-3">
          <QuickAdd scheduleToday={false} projectId={p.id} placeholder="Add a task to this project…" />
          <TaskList tasks={withDetails(db, tasks, todayKL())} goals={options.goals} planItems={options.planItems} projects={options.projects} empty="No tasks for this project yet." />
        </div>
      </HudPanel>
      <HudPanel title="Screenshots" icon={ImageIcon} tag={shots.length} index={6}>
        <ProjectScreenshots projectId={p.id} shots={shots} />
      </HudPanel>
    </div>
  );
}
