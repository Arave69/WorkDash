import { clampPct, ringDashOffset } from "@/lib/hud";

export function Ring({ pct, size, stroke, label, glow }: { pct: number; size: number; stroke: number; label: string; glow?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const arcStyle = { "--len": c, "--off": ringDashOffset(pct, c), strokeDasharray: c } as React.CSSProperties;
  return (
    <div
      role="progressbar"
      aria-valuenow={clampPct(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className="shrink-0"
      style={{ width: size, height: size }}
    >
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true" style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-brand/15" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="square"
          className={`animate-draw stroke-brand ${glow ? "drop-shadow-[0_0_6px_var(--cc-accent)]" : ""}`}
          style={arcStyle}
        />
      </svg>
    </div>
  );
}
