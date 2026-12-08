"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRightIcon } from "lucide-react";

type Day = { date: string; done: number; total: number };

const H = 176;
const PAD = { top: 12, right: 32, bottom: 24, left: 28 };
// Dark ring around point marks so they stand off the line behind them.
const RING = "#0F1219";

const fmtDay = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-MY", { ...opts, timeZone: "UTC" });
const longDay = (d: Day) => fmtDay(d.date, { weekday: "short", day: "numeric", month: "short" });

/** Tasks done per day as one line, oldest first; the last point is today. Pointer or arrow keys read any day. */
export function TrendChart({ days }: { days: Day[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  const last = days.length - 1;
  const max = Math.max(...days.map((d) => d.done));
  // Even top so the middle tick is a whole number.
  const top = max <= 4 ? 4 : Math.ceil(max / 2) * 2;
  const plotW = Math.max(w - PAD.left - PAD.right, 1);
  const base = H - PAD.bottom;
  const x = (i: number) => PAD.left + (i / last) * plotW;
  const y = (v: number) => base - (v / top) * (base - PAD.top);
  const line = "M" + days.map((d, i) => `${x(i).toFixed(1)},${y(d.done).toFixed(1)}`).join("L");
  const area = `${line}L${x(last).toFixed(1)},${base}L${PAD.left},${base}Z`;
  const sum = days.reduce((n, d) => n + d.done, 0);
  const today = days[last];
  const h = hover == null ? null : days[hover];

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - PAD.left) / plotW) * last);
    setHover(Math.min(last, Math.max(0, i)));
  };
  const step = (e: React.KeyboardEvent) => {
    const cur = hover ?? last + 1;
    const next = ({ ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: last } as Record<string, number>)[e.key];
    if (next == null) return;
    e.preventDefault();
    setHover(Math.min(last, Math.max(0, next)));
  };

  return (
    <>
      <p className="mb-2 text-sm text-text-muted">
        <span className="mr-1.5 text-2xl font-semibold tracking-tight text-heading tabular-nums">{sum}</span>
        done in {days.length} days · {(sum / days.length).toFixed(1)} a day on average
      </p>
      <div
        ref={box}
        tabIndex={0}
        role="group"
        aria-roledescription="chart"
        aria-label={`Tasks done per day, last ${days.length} days. Use the arrow keys to read each day.`}
        onKeyDown={step}
        onBlur={() => setHover(null)}
        className="relative rounded-lg"
        style={{ height: H }}
      >
        {w > 0 && (
          <svg width={w} height={H} aria-hidden="true" className="touch-none" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}>
            <defs>
              <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--cc-accent)" stopOpacity="0.2" />
                <stop offset="1" stopColor="var(--cc-accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, top / 2, top].map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.07)" shapeRendering="crispEdges" />
                <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-text-muted text-xs tabular-nums">
                  {t}
                </text>
              </g>
            ))}
            {[0, Math.round(last / 2), last].map((i, k) => (
              <text key={i} x={x(i)} y={H - 6} textAnchor={(["start", "middle", "end"] as const)[k]} className="fill-text-muted text-xs">
                {i === last ? "Today" : fmtDay(days[i].date, { day: "numeric", month: "short" })}
              </text>
            ))}
            <path d={area} fill="url(#trend-fill)" className="animate-fade" style={{ animationDelay: "0.3s" }} />
            {/* pathLength 1: the draw-in runs on a unit dash whatever the line's real length. */}
            <path
              d={line}
              pathLength={1}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={1}
              strokeDashoffset={0}
              className="animate-draw stroke-brand"
              style={{ "--len": 1, "--off": 0 } as React.CSSProperties}
            />
            <g className="animate-fade" style={{ animationDelay: "1s" }}>
              <circle cx={x(last)} cy={y(today.done)} r={10} className="fill-brand/15" />
              <circle cx={x(last)} cy={y(today.done)} r={4} stroke={RING} strokeWidth={2} className="fill-brand drop-shadow-[0_0_6px_rgba(79,195,209,0.9)]" />
              <text x={x(last) + 10} y={y(today.done)} dy="0.32em" className="fill-heading text-xs font-semibold tabular-nums">
                {today.done}
              </text>
            </g>
            {hover != null && h && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={base} stroke="var(--cc-border-strong)" />
                <circle cx={x(hover)} cy={y(h.done)} r={4} stroke={RING} strokeWidth={2} className="fill-brand" />
              </g>
            )}
          </svg>
        )}
        {hover != null && h && (
          // Pinned to the top of the plot beside the crosshair, so it never covers the point being read.
          <div
            aria-hidden="true"
            className="hud-overlay pointer-events-none absolute z-10 rounded-lg px-2.5 py-1.5 text-xs whitespace-nowrap"
            style={{
              top: PAD.top,
              left: x(hover),
              transform: hover > last / 2 ? "translateX(calc(-100% - 10px))" : "translateX(10px)",
            }}
          >
            <div className="font-medium text-heading">{longDay(h)}</div>
            <div className="text-text-muted tabular-nums">
              {h.done} done · {h.total} planned
            </div>
          </div>
        )}
        <p aria-live="polite" className="sr-only">
          {h && `${longDay(h)}: ${h.done} done of ${h.total} planned`}
        </p>
      </div>
      <details className="hud-details group mt-2">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 text-xs text-text-muted hover:text-text">
          <ChevronRightIcon aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-90" />
          Show as table
        </summary>
        {/* Right padding keeps the scrollbar off the last column. */}
        <div className="mt-2 max-h-56 overflow-y-auto pr-3 [scrollbar-width:thin]">
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">Tasks done per day, newest first</caption>
            <thead className="text-xs text-text-muted">
              <tr>
                <th scope="col" className="py-1 text-left font-medium">Date</th>
                <th scope="col" className="py-1 text-right font-medium">Done</th>
                <th scope="col" className="py-1 text-right font-medium">Planned</th>
              </tr>
            </thead>
            <tbody>
              {days.toReversed().map((d) => (
                <tr key={d.date} className="border-t border-border">
                  <td className="py-1">{longDay(d)}</td>
                  <td className="py-1 text-right">{d.done}</td>
                  <td className="py-1 text-right text-text-muted">{d.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
