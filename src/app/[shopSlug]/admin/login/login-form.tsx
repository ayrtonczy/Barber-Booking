"use client";

import { useActionState } from "react";
import { login } from "../auth-actions";
import { idle } from "../types";

export function LoginForm({ shopSlug }: { shopSlug: string }) {
  const [state, action, pending] = useActionState(login, idle);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="shopSlug" value={shopSlug} />
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Password</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          autoFocus
          className="block h-11 w-full rounded-xl border border-zinc-300 px-3.5 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-200"
        />
      </label>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="h-11 w-full rounded-full bg-zinc-900 font-semibold text-white hover:bg-zinc-700 disabled:bg-zinc-400"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
