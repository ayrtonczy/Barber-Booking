"use client";

import { startTransition, useActionState, useState } from "react";
import { blockTime } from "./calendar-actions";
import { idle } from "./types";

export function BlockTimeForm({
  shopSlug,
  date,
  weekday,
  barbers,
}: {
  shopSlug: string;
  date: string;
  weekday: string;
  barbers: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(blockTime, idle);

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={barbers.length === 0}
          className="h-10 rounded-full bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-700 disabled:bg-zinc-400"
        >
          Block time
        </button>
        {state.status === "success" && <p className="text-sm text-emerald-700">{state.message}</p>}
      </div>
    );
  }

  return (
    <form
      // Submit manually so a validation error doesn't clear the fields.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="rounded-2xl border border-zinc-200 bg-white p-4"
    >
      <input type="hidden" name="shopSlug" value={shopSlug} />
      <input type="hidden" name="date" value={date} />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto_1fr]">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-600">Barber</span>
          <select name="barberId" className={inputClass} defaultValue={barbers[0]?.id}>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-600">From</span>
          <input type="time" name="start" step={900} defaultValue="12:00" required className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-600">To</span>
          <input type="time" name="end" step={900} defaultValue="12:30" required className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-zinc-600">Reason (optional)</span>
          <input name="reason" maxLength={100} placeholder="Lunch" className={inputClass} />
        </label>
      </div>

      <fieldset className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <legend className="sr-only">Repeat</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="repeat" value="once" defaultChecked className="accent-zinc-900" />
          This day only
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="repeat" value="weekly" className="accent-zinc-900" />
          Every {weekday}
        </label>
      </fieldset>

      {state.status === "error" && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {state.message}
        </p>
      )}
      {state.status === "success" && <p className="mt-3 text-sm text-emerald-700">{state.message}</p>}

      <div className="mt-4 flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-10 rounded-full bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-700 disabled:bg-zinc-400"
        >
          {pending ? "Saving…" : "Block"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-10 rounded-full px-4 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
        >
          Close
        </button>
      </div>
    </form>
  );
}

const inputClass =
  "block h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-200";
