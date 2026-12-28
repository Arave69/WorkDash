import { isWeekend, klInput } from "./dates";

/** `worked`: time was logged today, or a task was finished today. `lastOpen`: the last day before today with activity, when it is not wrapped up. */
export type DayState = { today: string; planned: boolean; wrapped: boolean; worked: boolean; lastOpen: string | null };

/** "HH:mm" in Kuala Lumpur, or null when that reminder is off. */
export type DayTimes = { plan: string | null; wrap: string | null };

export type DayPrompt = { kind: "plan" | "wrap"; day: string; notify: boolean };

export function promptKey(p: DayPrompt): string {
  return `${p.kind}:${p.day}`;
}

/** What to ask now, or null. Today comes first, so that an old wrap-up never holds back a reminder for today. */
export function dayPrompt(s: DayState, times: DayTimes, nowMs: number, skipped: string[]): DayPrompt | null {
  const [today, time] = klInput(nowMs).split("T");
  if (s.today !== today) return null;
  const due = (at: string | null) => at !== null && time >= at && !isWeekend(today);
  const wrapToday: DayPrompt = { kind: "wrap", day: today, notify: true };
  const prompts: DayPrompt[] = [];
  if (due(times.wrap) && s.worked && !s.wrapped) prompts.push(wrapToday);
  // Once the wrap-up was put off, the day is over and needs no plan.
  if (due(times.plan) && !s.planned && !s.wrapped && !skipped.includes(promptKey(wrapToday))) prompts.push({ kind: "plan", day: today, notify: true });
  if (times.wrap !== null && s.lastOpen !== null) prompts.push({ kind: "wrap", day: s.lastOpen, notify: false });
  return prompts.find((p) => !skipped.includes(promptKey(p))) ?? null;
}

/** The prompt keys kept in the browser. Anything unreadable counts as none. */
export function parseKeys(raw: string | null): string[] {
  try {
    const keys: unknown = JSON.parse(raw ?? "");
    return Array.isArray(keys) && keys.every((k) => typeof k === "string") ? keys : [];
  } catch {
    return [];
  }
}

/** Only the latest 20 are kept. */
export function addKey(keys: string[], key: string): string[] {
  return [...keys.filter((k) => k !== key), key].slice(-20);
}

export function timeOr(value: string | null, fallback: string): string {
  return value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
}
