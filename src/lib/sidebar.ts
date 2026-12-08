/** Cookie holding the desktop sidebar state, so the server renders it the way it was left. */
export const SIDEBAR_COOKIE = "cc-sidebar";

/** Badge counts keyed by nav href; `label` finishes the screen-reader text, e.g. "3 open today". */
export type NavCounts = Partial<Record<string, { n: number; label: string }>>;
