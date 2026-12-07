import { monthRange, weekRange } from "./dates"; // relative: schema.ts imports this file

export const HORIZONS = ["weekly", "monthly", "short", "long"] as const;
export type Horizon = (typeof HORIZONS)[number];

export const HORIZON_LABEL: Record<Horizon, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  short: "Short-term",
  long: "Long-term",
};

/** Default target date for a new goal: end of this week or month, else none. */
export function defaultTarget(horizon: Horizon, today: string): string | null {
  if (horizon === "weekly") return weekRange(today)[1];
  if (horizon === "monthly") return monthRange(today)[1];
  return null;
}
