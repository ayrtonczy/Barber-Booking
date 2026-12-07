import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireOwnerShop, type OwnerShop } from "@/lib/owner-session";
import { gapsBetween, intersectIntervals, mergeIntervals, subtractInterval, type Interval } from "@/lib/intervals";
import {
  addDays,
  dayOfWeek,
  formatLongDate,
  formatMinutes,
  formatPrice,
  isDateString,
  localDate,
  minutesIntoDay,
  zonedTimeToUtc,
} from "@/lib/time";
import { AdminHeader } from "./admin-header";
import { BlockTimeForm } from "./block-time-form";
import { removeTimeOff, removeWeeklyBreak } from "./calendar-actions";
import { DatePicker } from "./date-picker";

export const metadata: Metadata = {
  title: "Calendar",
  robots: { index: false },
};

const PX_PER_MIN = 1.4;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function CalendarPage({ params, searchParams }: PageProps<"/[shopSlug]/admin">) {
  return (
    <div className="min-h-dvh bg-zinc-50 font-sans text-zinc-900">
      <Suspense fallback={<CalendarSkeleton />}>
        <Calendar params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Props = Pick<PageProps<"/[shopSlug]/admin">, "params" | "searchParams">;

async function Calendar({ params, searchParams }: Props) {
  const { shopSlug } = await params;
  const shop = await requireOwnerShop(shopSlug);
  const { date: dateParam } = await searchParams;

  const now = new Date();
  const today = localDate(now, shop.timezone);
  const date = typeof dateParam === "string" && isDateString(dateParam) ? dateParam : today;
  const day = await loadDay(shop, date);

  const basePath = `/${encodeURIComponent(shop.slug)}/admin`;
  const nowMinute = date === today ? minutesIntoDay(now, date, shop.timezone) : null;
  const active = day.appointments.filter((a) => a.status !== "CANCELLED");
  const cancelled = day.appointments.length - active.length;
  const bookedCents = active
    .filter((a) => a.status === "CONFIRMED" || a.status === "PENDING" || a.status === "COMPLETED")
    .reduce((sum, a) => sum + a.priceCents, 0);

  return (
    <>
      <AdminHeader shop={shop} active="calendar" />
      <main className="mx-auto max-w-7xl px-4 py-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <NavLink href={`${basePath}?date=${addDays(date, -1)}`} label="Previous day">
              ‹
            </NavLink>
            <NavLink href={`${basePath}?date=${addDays(date, 1)}`} label="Next day">
              ›
            </NavLink>
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            {formatLongDate(date)}
            {date === today && <span className="ml-2 text-sm font-medium text-zinc-500">Today</span>}
          </h1>
          <div className="ml-auto flex items-center gap-2">
            {date !== today && (
              <Link href={basePath} className="h-9 rounded-lg border border-zinc-300 bg-white px-3 text-sm leading-9 hover:bg-zinc-100">
                Today
              </Link>
            )}
            <DatePicker value={date} basePath={basePath} />
          </div>
        </div>

        <p className="mt-1 text-sm text-zinc-500">
          {active.length} appointment{active.length === 1 ? "" : "s"} · {formatPrice(bookedCents, shop.currency)} booked
          {cancelled > 0 && ` · ${cancelled} cancelled`}
          {day.shopOpen.length === 0 && " · Shop closed"}
        </p>

        <div className="mt-4">
          <BlockTimeForm
            key={date}
            shopSlug={shop.slug}
            date={date}
            weekday={WEEKDAYS[dayOfWeek(date)]}
            barbers={day.barbers.filter((b) => b.isActive).map((b) => ({ id: b.id, name: b.name }))}
          />
        </div>

        {day.barbers.length === 0 ? (
          <p className="mt-6 rounded-2xl bg-white px-4 py-10 text-center text-sm text-zinc-500">No active barbers.</p>
        ) : (
          <DayGrid shop={shop} date={date} day={day} nowMinute={nowMinute} />
        )}
      </main>
    </>
  );
}

async function loadDay(shop: OwnerShop, date: string) {
  const dow = dayOfWeek(date);
  const dayStart = zonedTimeToUtc(date, 0, shop.timezone);
  const dayEnd = zonedTimeToUtc(addDays(date, 1), 0, shop.timezone);
  const overlapsDay = { startTime: { lt: dayEnd }, endTime: { gt: dayStart } };

  const [hours, barbers, appointments, timeOff] = await Promise.all([
    prisma.shopHours.findMany({ where: { shopId: shop.id, dayOfWeek: dow } }),
    prisma.barber.findMany({
      // Active barbers, plus inactive ones who still have appointments this day.
      where: { shopId: shop.id, OR: [{ isActive: true }, { appointments: { some: overlapsDay } }] },
      orderBy: { name: "asc" },
      include: { schedules: { where: { dayOfWeek: dow } } },
    }),
    prisma.appointment.findMany({
      where: { shopId: shop.id, ...overlapsDay },
      orderBy: { startTime: "asc" },
      include: { customer: { select: { name: true, phone: true } }, service: { select: { name: true } } },
    }),
    prisma.barberTimeOff.findMany({
      where: { shopId: shop.id, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } },
      orderBy: { startsAt: "asc" },
    }),
  ]);

  const toMinutes = (at: Date) => Math.min(Math.max(minutesIntoDay(at, date, shop.timezone), 0), 24 * 60);
  return {
    dow,
    shopOpen: mergeIntervals(hours.map((h) => ({ start: h.openMinute, end: h.closeMinute }))),
    barbers: barbers.map((b) => ({
      id: b.id,
      name: b.name,
      isActive: b.isActive,
      schedule: mergeIntervals(b.schedules.map((s) => ({ start: s.startMinute, end: s.endMinute }))),
    })),
    appointments: appointments.map((a) => ({
      id: a.id,
      barberId: a.barberId,
      status: a.status,
      priceCents: a.priceCents,
      customerName: a.customer.name,
      customerPhone: a.customer.phone,
      serviceName: a.service.name,
      start: toMinutes(a.startTime),
      end: toMinutes(a.endTime),
    })),
    timeOff: timeOff.map((t) => ({
      id: t.id,
      barberId: t.barberId,
      reason: t.reason,
      start: toMinutes(t.startsAt),
      end: toMinutes(t.endsAt),
    })),
  };
}

type Day = Awaited<ReturnType<typeof loadDay>>;

function DayGrid({ shop, date, day, nowMinute }: { shop: OwnerShop; date: string; day: Day; nowMinute: number | null }) {
  // Visible range: whole hours covering shop hours, schedules and bookings.
  const points = [
    ...day.shopOpen.flatMap((i) => [i.start, i.end]),
    ...day.barbers.flatMap((b) => b.schedule.flatMap((i) => [i.start, i.end])),
    ...day.appointments.flatMap((a) => [a.start, a.end]),
  ];
  const axis: Interval = points.length
    ? { start: Math.floor(Math.min(...points) / 60) * 60, end: Math.ceil(Math.max(...points) / 60) * 60 }
    : { start: 9 * 60, end: 18 * 60 };
  const hours = Array.from({ length: (axis.end - axis.start) / 60 + 1 }, (_, i) => axis.start + i * 60);
  const height = (axis.end - axis.start) * PX_PER_MIN;
  const y = (minute: number) => (minute - axis.start) * PX_PER_MIN;
  const showNow = nowMinute !== null && nowMinute >= axis.start && nowMinute <= axis.end;

  return (
    <div className="mt-5 overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
      <div
        className="grid min-w-max"
        style={{ gridTemplateColumns: `3.5rem repeat(${day.barbers.length}, minmax(11rem, 1fr))` }}
      >
        {/* Header row */}
        <div className="sticky left-0 z-20 border-b border-zinc-200 bg-white" />
        {day.barbers.map((b) => {
          const count = day.appointments.filter((a) => a.barberId === b.id && a.status !== "CANCELLED").length;
          return (
            <div key={b.id} className="border-b border-l border-zinc-200 px-3 py-2.5">
              <p className="truncate font-semibold">
                {b.name}
                {!b.isActive && <span className="ml-1.5 text-xs font-normal text-zinc-500">(inactive)</span>}
              </p>
              <p className="text-xs text-zinc-500">
                {b.schedule.length === 0 ? "Not working" : `${count} booked`}
              </p>
            </div>
          );
        })}

        {/* Time gutter */}
        <div className="sticky left-0 z-20 bg-white" style={{ height }}>
          {hours.map((m) => (
            <span
              key={m}
              className={`absolute right-2 text-[11px] text-zinc-400 ${m === axis.start ? "translate-y-0.5" : "-translate-y-1/2"}`}
              style={{ top: y(m) }}
            >
              {m < axis.end ? formatMinutes(m).replace(":00", "") : ""}
            </span>
          ))}
        </div>

        {/* Barber columns */}
        {day.barbers.map((b) => {
          const working = intersectIntervals(b.schedule, day.shopOpen);
          const offHours = working.reduce((rest, w) => subtractInterval(rest, w), [axis] as Interval[]);
          const weeklyBreaks = gapsBetween(b.schedule);
          return (
            <div key={b.id} className="relative border-l border-zinc-200" style={{ height }}>
              {hours.map((m) => (
                <div key={m} className="absolute inset-x-0 border-t border-zinc-100" style={{ top: y(m) }} />
              ))}

              {offHours.map((i) => (
                <div
                  key={`off-${i.start}`}
                  className="absolute inset-x-0 bg-[repeating-linear-gradient(135deg,var(--color-zinc-100)_0,var(--color-zinc-100)_6px,var(--color-zinc-50)_6px,var(--color-zinc-50)_12px)]"
                  style={{ top: y(i.start), height: (i.end - i.start) * PX_PER_MIN }}
                  aria-hidden="true"
                />
              ))}

              {weeklyBreaks.map((g) => (
                <Block
                  key={`wb-${g.start}`}
                  top={y(g.start)}
                  height={(g.end - g.start) * PX_PER_MIN}
                  tone="break"
                  title={`Weekly break · ${formatMinutes(g.start)}–${formatMinutes(g.end)}`}
                  remove={{
                    action: removeWeeklyBreak,
                    label: `Remove weekly ${WEEKDAYS[day.dow]} break ${formatMinutes(g.start)}–${formatMinutes(g.end)} for ${b.name}`,
                    fields: { shopSlug: shop.slug, barberId: b.id, dayOfWeek: day.dow, start: g.start, end: g.end },
                  }}
                />
              ))}

              {day.timeOff
                .filter((t) => t.barberId === b.id)
                .map((t) => (
                  <Block
                    key={t.id}
                    top={y(t.start)}
                    height={(t.end - t.start) * PX_PER_MIN}
                    tone="blocked"
                    title={`${t.reason ?? "Blocked"} · ${formatMinutes(t.start)}–${formatMinutes(t.end)}`}
                    remove={{
                      action: removeTimeOff,
                      label: `Remove block ${formatMinutes(t.start)}–${formatMinutes(t.end)} for ${b.name}`,
                      fields: { shopSlug: shop.slug, id: t.id },
                    }}
                  />
                ))}

              {day.appointments
                .filter((a) => a.barberId === b.id && a.status !== "CANCELLED")
                .map((a) => (
                  <AppointmentCard key={a.id} appt={a} top={y(a.start)} height={(a.end - a.start) * PX_PER_MIN} />
                ))}

              {showNow && (
                <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-red-500" style={{ top: y(nowMinute!) }} />
              )}
            </div>
          );
        })}
      </div>
      <p className="sr-only">Calendar for {date}</p>
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  CONFIRMED: "bg-zinc-900 text-white",
  PENDING: "bg-amber-100 text-amber-950 ring-1 ring-amber-300",
  COMPLETED: "bg-zinc-200 text-zinc-600",
  NO_SHOW: "bg-red-50 text-red-800 ring-1 ring-red-200",
};
const STATUS_LABELS: Record<string, string> = { PENDING: "Pending", COMPLETED: "Done", NO_SHOW: "No-show" };

function AppointmentCard({
  appt,
  top,
  height,
}: {
  appt: Day["appointments"][number];
  top: number;
  height: number;
}) {
  const time = `${formatMinutes(appt.start)}–${formatMinutes(appt.end)}`;
  return (
    <div
      className={`absolute inset-x-1 z-[5] overflow-hidden rounded-lg px-2 py-1 text-xs leading-tight ${STATUS_STYLES[appt.status] ?? ""}`}
      style={{ top: top + 1, height: Math.max(height - 2, 16) }}
      title={`${time}\n${appt.customerName} · ${appt.serviceName}${appt.customerPhone ? `\n${appt.customerPhone}` : ""}`}
    >
      <p className="truncate">
        <span className="font-semibold">{appt.customerName}</span>
        <span className="opacity-75"> · {formatMinutes(appt.start)}</span>
        {STATUS_LABELS[appt.status] && <span className="opacity-75"> · {STATUS_LABELS[appt.status]}</span>}
      </p>
      {height >= 34 && <p className="truncate opacity-75">{appt.serviceName}</p>}
      {height >= 50 && appt.customerPhone && (
        <a href={`tel:${appt.customerPhone}`} className="block truncate underline-offset-2 opacity-75 hover:underline">
          {appt.customerPhone}
        </a>
      )}
    </div>
  );
}

function Block({
  top,
  height,
  tone,
  title,
  remove,
}: {
  top: number;
  height: number;
  tone: "break" | "blocked";
  title: string;
  remove: { action: (fd: FormData) => Promise<void>; label: string; fields: Record<string, string | number> };
}) {
  return (
    <div
      className={`absolute inset-x-1 z-[4] flex items-start justify-between gap-1 overflow-hidden rounded-lg border border-dashed px-2 py-1 text-xs ${
        tone === "blocked" ? "border-amber-400 bg-amber-50 text-amber-900" : "border-zinc-300 bg-zinc-100 text-zinc-600"
      }`}
      style={{ top: top + 1, height: Math.max(height - 2, 16) }}
    >
      <span className="truncate font-medium">{title}</span>
      <form action={remove.action}>
        {Object.entries(remove.fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <button
          type="submit"
          aria-label={remove.label}
          title="Remove"
          className="-mr-1 rounded px-1 leading-none hover:bg-black/10"
        >
          ×
        </button>
      </form>
    </div>
  );
}

function NavLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-300 bg-white text-lg hover:bg-zinc-100"
    >
      {children}
    </Link>
  );
}

function CalendarSkeleton() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-4 py-5" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-64 rounded bg-zinc-200" />
      <div className="mt-6 h-[28rem] rounded-2xl bg-zinc-200" />
    </div>
  );
}
