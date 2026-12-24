const klDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kuala_Lumpur",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date (YYYY-MM-DD) in Asia/Kuala_Lumpur. */
export function todayKL(now: Date = new Date()): string {
  return klDate.format(now);
}

/** Monday..Sunday (YYYY-MM-DD) of the week holding `date`. */
export function weekRange(date: string): [string, string] {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  const monday = addDays(date, dow === 0 ? -6 : 1 - dow);
  return [monday, addDays(monday, 6)];
}

/** First..last day (YYYY-MM-DD) of the month holding `date`. */
export function monthRange(date: string): [string, string] {
  const [y, m] = date.split("-").map(Number);
  // day 0 of next month = last day of this month
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ym = date.slice(0, 7);
  return [`${ym}-01`, `${ym}-${String(last).padStart(2, "0")}`];
}

/** Add n calendar days to a YYYY-MM-DD date. */
export function addDays(date: string, n: number): string {
  // UTC noon avoids any offset pushing the result across a day boundary.
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** True for a YYYY-MM-DD day that exists in the calendar. */
export function isRealDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  // An impossible day such as 2026-02-31 is either invalid or rolls over to another date.
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** A real day in 2000 to 2199. Text comparison and day loops break once a year needs five digits. */
export function isPlanDate(v: string): boolean {
  return isRealDate(v) && v >= "2000" && v < "2200";
}

export function isWeekend(day: string): boolean {
  return new Date(`${day}T12:00:00Z`).getUTCDay() % 6 === 0; // 0 = Sunday, 6 = Saturday
}

/** Midnight in Asia/Kuala_Lumpur at the start of `day`. */
export function dayStartMs(day: string): number {
  return Date.parse(`${day}T00:00:00+08:00`);
}

/** A moment as the Kuala Lumpur "YYYY-MM-DDTHH:mm" a datetime-local field takes, whatever the computer's zone is. */
export function klInput(ms: number): string {
  return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 16);
}

/** The reverse of `klInput`. NaN when the field is empty or incomplete. */
export function klInputMs(value: string): number {
  return Date.parse(`${value}:00+08:00`);
}
