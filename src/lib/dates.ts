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
