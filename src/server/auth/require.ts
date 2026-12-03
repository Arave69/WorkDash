import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession } from "./session";

/** Same check as requireSession, for route handlers that answer 401 instead of redirecting. */
export async function hasSession(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token, process.env.SESSION_SECRET ?? "", Date.now());
}

/**
 * Call first in every server action. The proxy's redirect is only an
 * optimistic check: actions can be POSTed to any path, including /login.
 * An expired or rotated session sends the user back to /login.
 */
export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySession(token, process.env.SESSION_SECRET ?? "", Date.now()))) {
    redirect("/login");
  }
}
