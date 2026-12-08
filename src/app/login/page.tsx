"use client";

import { useActionState } from "react";
import { loginAction } from "./actions";

export default function LoginPage() {
  const [error, action, pending] = useActionState(loginAction, null);
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form action={action} className="w-full max-w-sm space-y-4 hud-panel p-6">
        <h1 className="text-xl font-semibold tracking-tight">Command Center</h1>
        <label className="block space-y-1 text-sm">
          <span className="text-text-muted">Passcode</span>
          <input
            name="passcode"
            type="password"
            autoFocus
            required
            autoComplete="current-password"
            className="w-full rounded-lg border border-input bg-surface-2 px-3 py-2 outline-none focus:border-brand"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button
          disabled={pending}
          className="w-full rounded-lg bg-brand px-3 py-2 font-medium text-bg disabled:opacity-60"
        >
          {pending ? "Checking…" : "Unlock"}
        </button>
      </form>
    </main>
  );
}
