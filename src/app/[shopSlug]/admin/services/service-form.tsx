"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { saveService } from "./actions";
import { idle } from "../types";

export type EditableService = {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: string; // "30.00"
  isActive: boolean;
  barberIds: string[];
  upcomingCount: number;
};

export function ServiceForm({
  shopSlug,
  service,
  barbers,
  currency,
}: {
  shopSlug: string;
  service?: EditableService;
  barbers: { id: string; name: string }[];
  currency: string;
}) {
  const [state, action, pending] = useActionState(saveService, idle);
  const isNew = !service;
  const formRef = useRef<HTMLFormElement>(null);

  // After adding a service, clear the add form but keep the success message.
  useEffect(() => {
    if (isNew && state.status === "success") formRef.current?.reset();
  }, [isNew, state]);

  return (
    <form
      ref={formRef}
      // Submit manually so a validation error doesn't clear what was typed.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className={`rounded-2xl border bg-white p-4 ${service && !service.isActive ? "border-dashed border-zinc-300" : "border-zinc-200"}`}
    >
      <input type="hidden" name="shopSlug" value={shopSlug} />
      {service && <input type="hidden" name="id" value={service.id} />}

      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <Field label="Name">
          <input name="name" required maxLength={60} defaultValue={service?.name} className={inputClass} />
        </Field>
        <Field label="Duration (min)">
          <input
            name="durationMinutes"
            type="number"
            inputMode="numeric"
            min={5}
            max={480}
            step={5}
            required
            defaultValue={service?.durationMinutes ?? 30}
            className={inputClass}
          />
        </Field>
        <Field label={`Price (${currency})`}>
          <input
            name="price"
            inputMode="decimal"
            required
            pattern="\d+(\.\d{1,2})?"
            defaultValue={service?.price}
            placeholder="30.00"
            className={inputClass}
          />
        </Field>
      </div>

      <Field label="Description (optional)" className="mt-3">
        <input name="description" maxLength={200} defaultValue={service?.description ?? ""} className={inputClass} />
      </Field>

      <fieldset className="mt-3">
        <legend className="mb-1.5 text-xs font-medium text-zinc-600">Offered by</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {barbers.map((b) => (
            <label key={b.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                name="barberIds"
                value={b.id}
                defaultChecked={isNew || service.barberIds.includes(b.id)}
                className="h-4 w-4 accent-zinc-900"
              />
              {b.name}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={service?.isActive ?? true} className="h-4 w-4 accent-zinc-900" />
          Bookable online
        </label>
        <button
          type="submit"
          disabled={pending}
          className="ml-auto h-9 rounded-full bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-700 disabled:bg-zinc-400"
        >
          {pending ? "Saving…" : isNew ? "Add service" : "Save"}
        </button>
      </div>

      {state.status !== "idle" && (
        <p role={state.status === "error" ? "alert" : "status"} className={`mt-2 text-sm ${state.status === "error" ? "text-red-600" : "text-emerald-700"}`}>
          {state.message}
        </p>
      )}
      {service && service.upcomingCount > 0 && (
        <p className="mt-2 text-xs text-zinc-500">
          Price and duration changes apply to new bookings. {service.upcomingCount} upcoming appointment
          {service.upcomingCount === 1 ? " keeps its" : "s keep their"} original price and length.
        </p>
      )}
    </form>
  );
}

function Field({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-zinc-600">{label}</span>
      {children}
    </label>
  );
}

const inputClass =
  "block h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-200";
