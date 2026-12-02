export type RequestInfo = {
  method: string;
  host: string | null;
  origin: string | null;
  pathname: string;
  port: string;
};

/**
 * Only this laptop may talk to the app: Host must be localhost (blocks DNS
 * rebinding) and state-changing requests must come from our own origin
 * (blocks other websites posting to localhost).
 */
export function checkRequest({ method, host, origin, port }: RequestInfo): "ok" | "forbidden" {
  const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
  if (!host || !hosts.includes(host)) return "forbidden";
  if (method === "GET" || method === "HEAD") return "ok";
  return origin && hosts.some((h) => origin === `http://${h}`) ? "ok" : "forbidden";
}
