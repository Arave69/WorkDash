import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { getLab } from "@/server/lab/service";
import { Prose } from "@/components/Prose";
import { Badge } from "@/components/ui/badge";
import { LabReview } from "@/components/lab/LabReview";
import { LabWorkspace } from "@/components/lab/LabWorkspace";

export default async function LabDetailPage({ params }: PageProps<"/lab/[id]">) {
  const lab = getLab(getDb(), (await params).id);
  if (!lab) notFound();

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-2 p-3">
        <Link href="/lab" className="text-sm text-text-muted hover:underline">
          ← All labs
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-hud text-xl uppercase tracking-[0.14em]">{lab.title}</h1>
          <Badge variant="secondary">{lab.status}</Badge>
          <span className="text-xs text-text-muted">
            {lab.runtime} · {lab.cloud} · {lab.difficulty}
          </span>
        </div>
      </div>
      <section aria-label="Brief" className="hud-panel p-4 text-sm">
        <Prose text={lab.briefMd} clickable />
      </section>
      {lab.hintsMd && (
        <details className="hud-panel p-4 text-sm">
          <summary className="cursor-pointer font-medium">Hints</summary>
          <div className="pt-2">
            <Prose text={lab.hintsMd} clickable />
          </div>
        </details>
      )}
      {lab.setupCode && (
        <details className="hud-panel p-4 text-sm">
          <summary className="cursor-pointer font-medium">Setup code (runs before yours)</summary>
          <pre className="max-h-96 overflow-auto pt-2 font-mono text-xs whitespace-pre">{lab.setupCode}</pre>
        </details>
      )}
      <LabWorkspace labId={lab.id} runtime={lab.runtime} setupCode={lab.setupCode} solution={lab.solution} />
      {lab.feedbackMd && <LabReview threadId={lab.threadId} feedbackMd={lab.feedbackMd} />}
    </div>
  );
}
