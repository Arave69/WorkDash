import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "./session";

/**
 * Call first in every server action. The proxy's redirect is only an
 * optimistic check: actions can be POSTed to any path, including /login.
 */
export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySession(token, process.env.SESSION_SECRET ?? "", Date.now()))) {
    throw new Error("Unauthorized");
  }
}
