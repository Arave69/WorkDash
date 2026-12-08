import { clampPct, ringDashOffset } from "@/lib/hud";

export function Ring({ pct, size, stroke, label }: { pct: number; size: number; stroke: number; label: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = ringDashOffset(pct, c);
  // strokeDashoffset is the resting value; animate-draw only plays the entrance (and is off after boot)
  const arcStyle = { "--len": c, "--off": off, strokeDasharray: c, strokeDashoffset: off } as React.CSSProperties;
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
          // A round cap would draw a dot at 0%.
          strokeLinecap={pct > 0 ? "round" : "butt"}
          className="animate-draw stroke-brand transition-[stroke-dashoffset] duration-700 ease-out"
          style={arcStyle}
        />
      </svg>
    </div>
  );
}
