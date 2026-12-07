/** Shown while a dashboard page renders on the server: panel-shaped placeholders, not a spinner. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <div className="hud-skeleton h-14" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="hud-skeleton h-72" />
        <div className="grid gap-4">
          <div className="hud-skeleton h-32" />
          <div className="hud-skeleton h-32" />
        </div>
      </div>
    </div>
  );
}
