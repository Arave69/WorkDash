import type { adviceFor } from "@/lib/advice";

/** With no advice, `summary` says what the day held. */
export function Advice({ advice, summary }: { advice: ReturnType<typeof adviceFor>; summary: string }) {
  return (
    <section aria-labelledby="advice" className="hud-strip space-y-2 p-3">
      <h2 id="advice" tabIndex={-1} className="hud-title">
        {advice.length ? "Advice" : "Summary"}
      </h2>
      {advice.length ? (
        <ul className="space-y-2">
          {advice.map((a) => (
            <li key={a.fact} className="text-sm break-words">
              <p>{a.fact}</p>
              <p className="text-text-muted">{a.action}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">{summary}</p>
      )}
    </section>
  );
}
