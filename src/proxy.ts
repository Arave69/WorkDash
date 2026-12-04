import { NextResponse, type NextRequest } from "next/server";
import { checkRequest } from "@/server/auth/guard";
import { SESSION_COOKIE, verifySession } from "@/server/auth/session";

export async function proxy(req: NextRequest) {
  const verdict = checkRequest({
    method: req.method,
    host: req.headers.get("host"),
    origin: req.headers.get("origin"),
    pathname: req.nextUrl.pathname,
    port: process.env.PORT ?? "3000",
  });
  if (verdict === "forbidden") return new NextResponse("Forbidden", { status: 403 });

  if (req.nextUrl.pathname === "/login") return NextResponse.next();
  // Decorative background must load on the login page; exact path so other /local/ files never become public.
  if ((req.method === "GET" || req.method === "HEAD") && req.nextUrl.pathname === "/local/citadel.jpg") return NextResponse.next();
  // Server actions check the session themselves (requireSession); a 307 here
  // would hand the client HTML instead of an action response.
  if (req.method === "POST" && req.headers.has("next-action")) return NextResponse.next();

  const ok = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, process.env.SESSION_SECRET ?? "", Date.now());
  if (!ok && req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ok) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
