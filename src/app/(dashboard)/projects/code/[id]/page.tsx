import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, FolderIcon } from "lucide-react";
import { HudPanel } from "@/components/ui/hud-panel";
import { getDb } from "@/server/db/client";
import { sharedChats } from "@/server/projects/share";
import { getSnippet } from "@/server/projects/snippets";
import { CopyCodeButton } from "@/components/projects/CopyCodeButton";
import { AskClaudeButton } from "@/components/projects/AskClaudeButton";
import { HideSwitch } from "@/components/projects/HideSwitch";
import { TagEditor } from "@/components/projects/TagEditor";
import { DeleteSnippetButton } from "@/components/projects/DeleteSnippetButton";
import { SnippetEditor } from "@/components/projects/SnippetEditor";

export default async function SnippetPage({ params }: PageProps<"/projects/code/[id]">) {
  const { id } = await params;
  const d = getSnippet(getDb(), id);
  if (!d) notFound();
  const { snippet: s, tags, projects, visible } = d;

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <Link href="/projects/code" className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text">
          <ArrowLeftIcon className="size-3" aria-hidden="true" />
          Code library
        </Link>
        <h1 className="min-w-0 break-words text-lg font-semibold">{s.title}</h1>
        <TagEditor key={tags.map((t) => t.name).join("|")} target={{ kind: "snippet", id: s.id }} tags={tags} />
        <div className="flex flex-wrap items-center gap-1">
          <CopyCodeButton code={s.code} />
          <AskClaudeButton target={{ kind: "snippet", id: s.id }} visible={visible} />
          <HideSwitch
            target={{ kind: "snippet", id: s.id, hidden: s.hiddenFromClaude }}
            chats={sharedChats(getDb(), { snippetId: s.id })}
            reason={!visible && !s.hiddenFromClaude ? "Hidden from Claude because it is linked to a hidden project." : undefined}
          />
          <DeleteSnippetButton snippetId={s.id} title={s.title} />
        </div>
      </div>
      <SnippetEditor snippet={s} />
      <HudPanel title="Used in" icon={FolderIcon} index={1}>
        {projects.length ? (
          <ul className="space-y-1 text-sm">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="text-brand hover:underline">
                  {p.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-text-muted">Not linked to any project.</p>
        )}
      </HudPanel>
    </div>
  );
}
