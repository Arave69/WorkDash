const TRACKING = /^(utm_.*|fbclid|gclid)$/;

/** Canonical form used as the radar_items dedupe key. Throws on an unparsable url. */
export function normalizeUrl(u: string): string {
  const url = new URL(u); // lower-cases the host
  url.hash = "";
  // Filter raw segments so kept ones keep their encoding; URLSearchParams would re-encode them.
  const kept = url.search.slice(1).split("&").filter((seg) => seg && !TRACKING.test([...new URLSearchParams(seg).keys()][0] ?? ""));
  url.search = kept.length ? `?${kept.join("&")}` : ""; // "" also drops a bare trailing "?"
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}
