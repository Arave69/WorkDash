"use client";

import { useActionState } from "react";
import { loginAction } from "./actions";

export default function LoginPage() {
  const [error, action, pending] = useActionState(loginAction, null);
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form action={action} className="w-full max-w-sm space-y-4 rounded-lg border border-border bg-surface p-6">
        <h1 className="text-lg font-semibold">Command Center</h1>
        <label className="block space-y-1 text-sm">
          <span className="text-text-muted">Passcode</span>
          <input
            name="passcode"
            type="password"
            autoFocus
            required
            autoComplete="current-password"
            className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 outline-none focus:border-accent"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button
          disabled={pending}
          className="w-full rounded-md bg-accent px-3 py-2 font-medium text-bg disabled:opacity-60"
        >
          {pending ? "Checking…" : "Unlock"}
        </button>
      </form>
    </main>
  );
}
