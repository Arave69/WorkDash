import { addDays, isPlanDate, monthRange, weekRange } from "./dates";

type Params = Record<string, string | string[] | undefined>;

/**
 * The address of the Log page. `before` and `after` are a day in the range on either side;
 * `after` is null when that range has not started yet.
 */
export function parseLogQuery(params: Params, today: string) {
  // A repeated parameter arrives as an array, which counts as not valid.
  const one = (v: Params[string]) => (typeof v === "string" ? v : "");
  const view: "week" | "month" = one(params.view) === "month" ? "month" : "week";
  const given = one(params.day);
  const day = isPlanDate(given) && given <= today ? given : today;
  const [from, to] = view === "month" ? monthRange(day) : weekRange(day);
  const next = addDays(to, 1);
  return { view, day, q: one(params.q).trim(), from, to, before: addDays(from, -1), after: next <= today ? next : null };
}
