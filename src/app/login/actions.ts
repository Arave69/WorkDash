"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyPasscode } from "@/server/auth/passcode";
import { SESSION_COOKIE, SESSION_TTL_MS, signSession } from "@/server/auth/session";

export async function loginAction(_prev: string | null, form: FormData): Promise<string | null> {
  const pass = String(form.get("passcode") ?? "");
  const ok = await verifyPasscode(pass, process.env.PASSCODE_HASH ?? "");
  if (!ok) {
    await new Promise((r) => setTimeout(r, 1000)); // slow down guessing
    return "Wrong passcode";
  }
  (await cookies()).set(SESSION_COOKIE, await signSession(process.env.SESSION_SECRET!, Date.now()), {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    secure: false, // plain http on localhost
    maxAge: SESSION_TTL_MS / 1000,
  });
  redirect("/");
}

export async function lockAction() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
