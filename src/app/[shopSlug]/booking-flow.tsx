"use client";

import { useActionState, useEffect, useState } from "react";
import { bookAppointment } from "./actions";
import type { BarberOption, BookingState, DayOption, ServiceOption, SlotOption } from "./types";

type Props = {
  shop: { slug: string; name: string };
  services: ServiceOption[];
  barbers: BarberOption[];
  days: DayOption[];
};

type Step = "service" | "barber" | "time" | "details";
const STEPS: Step[] = ["service", "barber", "time", "details"];
const STEP_TITLES: Record<Step, string> = {
  service: "Choose a service",
  barber: "Choose a barber",
  time: "Pick a time",
  details: "Your details",
};
const ANY = "any";

export function BookingFlow(props: Props) {
  // Remounting with a new key resets every step and the action state.
  const [run, setRun] = useState(0);
  return <Flow key={run} {...props} onRestart={() => setRun((r) => r + 1)} />;
}

function Flow({ shop, services, barbers, days, onRestart }: Props & { onRestart: () => void }) {
  const [step, setStep] = useState<Step>("service");
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [barberId, setBarberId] = useState<string | null>(null);
  const [date, setDate] = useState(() => days.find((d) => !d.closed)?.date ?? days[0]?.date ?? "");
  const [slot, setSlot] = useState<SlotOption | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [state, formAction, pending] = useActionState<BookingState, FormData>(bookAppointment, { status: "idle" });
  const [dismissed, setDismissed] = useState<BookingState | null>(null);

  const service = services.find((s) => s.id === serviceId) ?? null;
  const eligibleBarbers = service ? barbers.filter((b) => b.serviceIds.includes(service.id)) : [];
  const barberLabel = barberId === ANY ? "Any available" : barbers.find((b) => b.id === barberId)?.name;
  const selectedDay = days.find((d) => d.date === date);

  const slotsUrl =
    service && barberId && date
      ? `/api/shops/${encodeURIComponent(shop.slug)}/slots?${new URLSearchParams({ serviceId: service.id, barberId, date })}`
      : null;
  const slots = useSlots(step === "time" ? slotsUrl : null, refresh);

  const error = state.status === "error" && state !== dismissed ? state : null;

  if (state.status === "success") {
    return <Confirmation shopName={shop.name} booking={state.booking} onRestart={onRestart} />;
  }

  const stepIndex = STEPS.indexOf(step);
  const goBack = () => setStep(STEPS[stepIndex - 1]);

  const chooseService = (id: string) => {
    setServiceId(id);
    // Keep the barber only if they also offer the new service.
    const keepBarber = barberId === ANY || barbers.find((b) => b.id === barberId)?.serviceIds.includes(id);
    if (!keepBarber) setBarberId(null);
    setSlot(null);
    setStep("barber");
  };
  const chooseBarber = (id: string) => {
    setBarberId(id);
    setSlot(null);
    setStep("time");
  };
  const chooseDate = (d: string) => {
    setDate(d);
    setSlot(null);
  };
  const pickAnotherTime = () => {
    setDismissed(state);
    setSlot(null);
    setRefresh((r) => r + 1);
    setStep("time");
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50/95 px-4 pb-3 pt-4 backdrop-blur">
        <div className="flex items-center gap-2">
          {stepIndex > 0 && (
            <button
              type="button"
              onClick={goBack}
              aria-label="Back"
              className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-200"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                <path
                  fillRule="evenodd"
                  d="M12.79 5.23a.75.75 0 0 1-.02 1.06L8.83 10l3.94 3.71a.75.75 0 1 1-1.04 1.08l-4.5-4.25a.75.75 0 0 1 0-1.08l4.5-4.25a.75.75 0 0 1 1.06.02Z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-zinc-500">{shop.name}</p>
            <h1 className="text-xl font-semibold tracking-tight">{STEP_TITLES[step]}</h1>
          </div>
        </div>
        <ol className="mt-3 flex gap-1.5" aria-label={`Step ${stepIndex + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <li key={s} className={`h-1 flex-1 rounded-full ${i <= stepIndex ? "bg-zinc-900" : "bg-zinc-200"}`} />
          ))}
        </ol>
      </header>

      <main className="flex-1 px-4 pb-32 pt-4">
        {step !== "service" && service && (
          <Summary
            items={[
              `${service.name} · ${service.durationMinutes} min · ${service.priceLabel}`,
              step !== "barber" ? barberLabel : undefined,
              step === "details" && slot && selectedDay
                ? `${selectedDay.weekday} ${selectedDay.month} ${selectedDay.day}, ${slot.label}`
                : undefined,
            ]}
          />
        )}

        {step === "service" &&
          (services.length === 0 ? (
            <Empty>This shop isn&apos;t taking online bookings yet.</Empty>
          ) : (
            <ul className="space-y-3">
              {services.map((s) => (
                <li key={s.id}>
                  <OptionCard selected={s.id === serviceId} onClick={() => chooseService(s.id)}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{s.name}</p>
                        {s.description && <p className="mt-0.5 text-sm text-zinc-500">{s.description}</p>}
                        <p className="mt-1 text-sm text-zinc-500">{s.durationMinutes} min</p>
                      </div>
                      <p className="shrink-0 font-semibold">{s.priceLabel}</p>
                    </div>
                  </OptionCard>
                </li>
              ))}
            </ul>
          ))}

        {step === "barber" &&
          (eligibleBarbers.length === 0 ? (
            <Empty>No barber offers this service right now.</Empty>
          ) : (
            <ul className="space-y-3">
              <li>
                <OptionCard selected={barberId === ANY} onClick={() => chooseBarber(ANY)}>
                  <div className="flex items-center gap-3">
                    <Avatar label="★" />
                    <div>
                      <p className="font-semibold">Any available</p>
                      <p className="text-sm text-zinc-500">Most times to choose from</p>
                    </div>
                  </div>
                </OptionCard>
              </li>
              {eligibleBarbers.map((b) => (
                <li key={b.id}>
                  <OptionCard selected={b.id === barberId} onClick={() => chooseBarber(b.id)}>
                    <div className="flex items-center gap-3">
                      <Avatar label={initials(b.name)} />
                      <div className="min-w-0">
                        <p className="font-semibold">{b.name}</p>
                        {b.bio && <p className="text-sm text-zinc-500">{b.bio}</p>}
                      </div>
                    </div>
                  </OptionCard>
                </li>
              ))}
            </ul>
          ))}

        {step === "time" && (
          <div className="space-y-5">
            <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1" role="listbox" aria-label="Date">
              {days.map((d) => {
                const selected = d.date === date;
                return (
                  <button
                    key={d.date}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    disabled={d.closed}
                    onClick={() => chooseDate(d.date)}
                    className={`flex w-16 shrink-0 snap-start flex-col items-center rounded-2xl border py-2 transition-colors ${
                      selected
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-400"
                    } disabled:border-transparent disabled:bg-zinc-100 disabled:text-zinc-400`}
                  >
                    <span className="text-xs font-medium uppercase">{d.weekday}</span>
                    <span className="text-lg font-semibold leading-tight">{d.day}</span>
                    <span className="text-xs">{d.closed ? "Closed" : d.month}</span>
                  </button>
                );
              })}
            </div>

            {error?.code === "slot_taken" && <Alert>{error.message}</Alert>}

            {slots.status === "loading" && (
              <div className="grid grid-cols-3 gap-2" aria-busy="true" aria-label="Loading times">
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="h-11 animate-pulse rounded-xl bg-zinc-200" />
                ))}
              </div>
            )}
            {slots.status === "error" && (
              <Empty>
                Couldn&apos;t load times.{" "}
                <button type="button" className="font-semibold underline" onClick={() => setRefresh((r) => r + 1)}>
                  Try again
                </button>
              </Empty>
            )}
            {slots.status === "ready" &&
              (slots.slots.length === 0 ? (
                <Empty>No times left on this day. Try another date.</Empty>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {slots.slots.map((s) => {
                    const selected = s.start === slot?.start;
                    return (
                      <button
                        key={s.start}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSlot(s)}
                        className={`h-11 rounded-xl border text-sm font-medium transition-colors ${
                          selected
                            ? "border-zinc-900 bg-zinc-900 text-white"
                            : "border-zinc-200 bg-white hover:border-zinc-400"
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              ))}
          </div>
        )}

        {step === "details" && service && barberId && slot && (
          <form id="booking-form" action={formAction} className="space-y-4" noValidate>
            <input type="hidden" name="shopSlug" value={shop.slug} />
            <input type="hidden" name="serviceId" value={service.id} />
            <input type="hidden" name="barberId" value={barberId} />
            <input type="hidden" name="start" value={slot.start} />

            <Field label="Name" error={error?.fieldErrors?.name}>
              <input
                name="name"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass(!!error?.fieldErrors?.name)}
              />
            </Field>
            <Field label="Phone" error={error?.fieldErrors?.phone} hint="We'll only use this about your booking.">
              <input
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass(!!error?.fieldErrors?.phone)}
              />
            </Field>

            {error && error.code !== "invalid" && (
              <Alert>
                {error.message}{" "}
                {error.code === "slot_taken" && (
                  <button type="button" className="font-semibold underline" onClick={pickAnotherTime}>
                    Choose another time
                  </button>
                )}
              </Alert>
            )}
          </form>
        )}
      </main>

      {step === "time" && slot && (
        <BottomBar>
          <PrimaryButton type="button" onClick={() => setStep("details")}>
            Continue · {slot.label}
          </PrimaryButton>
        </BottomBar>
      )}
      {step === "details" && (
        <BottomBar>
          <PrimaryButton type="submit" form="booking-form" disabled={pending}>
            {pending ? "Booking…" : "Confirm booking"}
          </PrimaryButton>
        </BottomBar>
      )}
    </div>
  );
}

type SlotsResult =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; slots: SlotOption[] };

/** Fetches slots for `url`. `refresh` forces a refetch of the same URL. */
function useSlots(url: string | null, refresh: number): SlotsResult {
  const key = url ? `${url}#${refresh}` : null;
  const [result, setResult] = useState<{ key: string; slots: SlotOption[] | null } | null>(null);

  useEffect(() => {
    if (!key || !url) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { slots: SlotOption[] }) => setResult({ key, slots: data.slots }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, slots: null });
      });
    return () => controller.abort();
  }, [key, url]);

  if (!key) return { status: "idle" };
  if (result?.key !== key) return { status: "loading" };
  return result.slots ? { status: "ready", slots: result.slots } : { status: "error" };
}

function Confirmation({
  shopName,
  booking,
  onRestart,
}: {
  shopName: string;
  booking: Extract<BookingState, { status: "success" }>["booking"];
  onRestart: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-10">
      <div className="flex flex-col items-center text-center" role="status">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-7 w-7" aria-hidden="true">
            <path
              fillRule="evenodd"
              d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z"
              clipRule="evenodd"
            />
          </svg>
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">You&apos;re booked!</h1>
        <p className="mt-1 text-zinc-500">See you at {shopName}.</p>
      </div>

      <dl className="mt-8 divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white">
        {[
          ["When", booking.whenLabel],
          ["Service", booking.serviceName],
          ["Barber", booking.barberName],
          ["Price", booking.priceLabel],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-zinc-500">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>

      <button
        type="button"
        onClick={onRestart}
        className="mt-6 h-12 rounded-full border border-zinc-300 bg-white font-semibold hover:bg-zinc-100"
      >
        Book another appointment
      </button>
    </div>
  );
}

function OptionCard({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`w-full rounded-2xl border bg-white p-4 text-left transition-colors active:bg-zinc-50 ${
        selected ? "border-zinc-900 ring-1 ring-zinc-900" : "border-zinc-200 hover:border-zinc-400"
      }`}
    >
      {children}
    </button>
  );
}

function Summary({ items }: { items: (string | undefined)[] }) {
  return (
    <ul className="mb-4 flex flex-wrap gap-1.5">
      {items.filter(Boolean).map((item) => (
        <li key={item} className="rounded-full bg-zinc-200/70 px-3 py-1 text-xs font-medium text-zinc-700">
          {item}
        </li>
      ))}
    </ul>
  );
}

function Avatar({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-semibold text-white"
    >
      {label}
    </span>
  );
}

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-sm text-red-600">{error}</span>
      ) : (
        hint && <span className="mt-1.5 block text-sm text-zinc-500">{hint}</span>
      )}
    </label>
  );
}

const inputClass = (invalid: boolean) =>
  `block h-12 w-full rounded-xl border bg-white px-3.5 text-base outline-none focus:ring-2 ${
    invalid ? "border-red-500 focus:ring-red-200" : "border-zinc-300 focus:border-zinc-900 focus:ring-zinc-200"
  }`;

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {children}
    </p>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-zinc-500">{children}</p>;
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-zinc-200 bg-white/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
      <div className="mx-auto max-w-md">{children}</div>
    </div>
  );
}

function PrimaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="h-12 w-full rounded-full bg-zinc-900 font-semibold text-white transition-colors hover:bg-zinc-700 disabled:bg-zinc-400"
    />
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
