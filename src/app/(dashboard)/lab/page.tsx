import { getDb } from "@/server/db/client";
import { listLabs } from "@/server/lab/service";
import { LabForm } from "@/components/lab/LabForm";
import { LabRow } from "@/components/lab/LabRow";

export default async function LabPage() {
  const labs = listLabs(getDb());
  return (
    <div className="space-y-4">
      <h1 className="hud-strip p-3 font-hud text-xl uppercase tracking-[0.14em]">Lab</h1>
      <LabForm />
      {!labs.length && <p className="hud-strip py-6 text-center text-sm text-text-muted">No labs yet. Generate one above.</p>}
      <ul className="space-y-2">
        {labs.map((l) => (
          <LabRow key={l.id} lab={{ id: l.id, title: l.title, scenarioType: l.scenarioType, cloud: l.cloud, difficulty: l.difficulty, status: l.status }} />
        ))}
      </ul>
    </div>
  );
}
