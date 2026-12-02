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

/** Add n calendar days to a YYYY-MM-DD date. */
export function addDays(date: string, n: number): string {
  // UTC noon avoids any offset pushing the result across a day boundary.
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
