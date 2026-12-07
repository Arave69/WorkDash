import Link from "next/link";
import { ArrowLeftIcon, ChevronRightIcon, FlaskConicalIcon } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { LAB_STATUS_CLASS } from "@/components/lab/LabRow";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { getLab } from "@/server/lab/service";
import { Prose } from "@/components/Prose";
import { LabReview } from "@/components/lab/LabReview";
import { LabWorkspace } from "@/components/lab/LabWorkspace";

export default async function LabDetailPage({ params }: PageProps<"/lab/[id]">) {
  const lab = getLab(getDb(), (await params).id);
  if (!lab) notFound();

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-2 p-3">
        <Link href="/lab" className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text hover:underline">
          <ArrowLeftIcon aria-hidden="true" className="size-3.5" />
          All labs
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <PageTitle icon={FlaskConicalIcon}>{lab.title}</PageTitle>
          <span className={`hud-pill ${LAB_STATUS_CLASS[lab.status]}`}>{lab.status}</span>
          <span className="text-xs text-text-muted">
            {lab.runtime} · {lab.cloud} · {lab.difficulty}
          </span>
        </div>
      </div>
      <section aria-label="Brief" className="hud-panel p-4 text-sm">
        <Prose text={lab.briefMd} clickable />
      </section>
      {lab.hintsMd && (
        <details className="hud-panel hud-details group p-4 text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-medium">
            <ChevronRightIcon aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-90" />
            Hints
          </summary>
          <div className="pt-2">
            <Prose text={lab.hintsMd} clickable />
          </div>
        </details>
      )}
      {lab.setupCode && (
        <details className="hud-panel hud-details group p-4 text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-medium">
            <ChevronRightIcon aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-90" />
            Setup code (runs before yours)
          </summary>
          <pre className="max-h-96 overflow-auto pt-2 font-mono text-xs whitespace-pre">{lab.setupCode}</pre>
        </details>
      )}
      <LabWorkspace labId={lab.id} runtime={lab.runtime} setupCode={lab.setupCode} solution={lab.solution} />
      {lab.feedbackMd && <LabReview threadId={lab.threadId} feedbackMd={lab.feedbackMd} />}
    </div>
  );
}
