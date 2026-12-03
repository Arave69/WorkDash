const TRACKING = /^(utm_.*|fbclid|gclid)$/;

/** Canonical form used as the radar_items dedupe key. Throws on an unparsable url. */
export function normalizeUrl(u: string): string {
  const url = new URL(u); // lower-cases the host
  url.hash = "";
  const drop = [...url.searchParams.keys()].filter((k) => TRACKING.test(k));
  for (const k of drop) url.searchParams.delete(k); // only touch the query when needed: it re-encodes
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}
