import { prisma } from "@/lib/prisma";
import { addDays, dayOfWeek, formatTime, localDate, zonedTimeToUtc } from "@/lib/time";

/** Slots start on this grid (minutes past local midnight). */
export const SLOT_STEP_MINUTES = 15;
/** How many days ahead customers can book, including today. */
export const BOOKING_WINDOW_DAYS = 14;

const ACTIVE_STATUSES = ["PENDING", "CONFIRMED"] as const;

export type Slot = {
  /** ISO timestamp (UTC) */
  start: string;
  /** e.g. "9:15 AM" in the shop's timezone */
  label: string;
  /** Barbers free for the whole service at this time, in preference order */
  barberIds: string[];
};

type ShopRef = { id: string; timezone: string };

/** Today's date in the shop's timezone, plus the last bookable date. */
export function bookingWindow(timezone: string, now = new Date()) {
  const first = localDate(now, timezone);
  return { first, last: addDays(first, BOOKING_WINDOW_DAYS - 1) };
}

/**
 * Active barbers in the shop who offer the service. With a barberId, only that
 * barber (or none, if they don't qualify). Ordered by name.
 */
export async function bookableBarbers(shopId: string, serviceId: string, barberId: string | null) {
  return prisma.barber.findMany({
    where: {
      shopId,
      isActive: true,
      services: { some: { serviceId } },
      ...(barberId ? { id: barberId } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

/**
 * Start times on `date` (shop-local) at which at least one of `barberIds` can
 * fit a `durationMinutes` appointment: inside both shop hours and the barber's
 * schedule, not overlapping their PENDING/CONFIRMED appointments or time off,
 * and not in the past.
 */
export async function availableSlots(opts: {
  shop: ShopRef;
  barberIds: string[];
  durationMinutes: number;
  date: string;
  now?: Date;
}): Promise<Slot[]> {
  const { shop, barberIds, durationMinutes, date } = opts;
  const now = opts.now ?? new Date();
  if (barberIds.length === 0) return [];

  const dow = dayOfWeek(date);
  const dayStart = zonedTimeToUtc(date, 0, shop.timezone);
  const dayEnd = zonedTimeToUtc(addDays(date, 1), 0, shop.timezone);
  const overlapsDay = { startTime: { lt: dayEnd }, endTime: { gt: dayStart } };

  const [shopHours, schedules, appointments, timeOff] = await Promise.all([
    prisma.shopHours.findMany({ where: { shopId: shop.id, dayOfWeek: dow } }),
    prisma.barberSchedule.findMany({
      where: { shopId: shop.id, dayOfWeek: dow, barberId: { in: barberIds } },
    }),
    prisma.appointment.findMany({
      where: { shopId: shop.id, barberId: { in: barberIds }, status: { in: [...ACTIVE_STATUSES] }, ...overlapsDay },
      select: { barberId: true, startTime: true, endTime: true },
    }),
    prisma.barberTimeOff.findMany({
      where: { shopId: shop.id, barberId: { in: barberIds }, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } },
      select: { barberId: true, startsAt: true, endsAt: true },
    }),
  ]);

  const busy = new Map<string, { start: number; end: number }[]>();
  const addBusy = (barberId: string, start: Date, end: Date) => {
    const list = busy.get(barberId) ?? [];
    list.push({ start: start.getTime(), end: end.getTime() });
    busy.set(barberId, list);
  };
  appointments.forEach((a) => addBusy(a.barberId, a.startTime, a.endTime));
  timeOff.forEach((t) => addBusy(t.barberId, t.startsAt, t.endsAt));

  const durationMs = durationMinutes * 60_000;
  const freeAt = new Map<number, Set<string>>(); // start ms -> barber ids

  for (const s of schedules) {
    for (const h of shopHours) {
      const lo = Math.max(s.startMinute, h.openMinute);
      const hi = Math.min(s.endMinute, h.closeMinute);
      const firstStart = Math.ceil(lo / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
      for (let m = firstStart; m + durationMinutes <= hi; m += SLOT_STEP_MINUTES) {
        const start = zonedTimeToUtc(date, m, shop.timezone).getTime();
        const end = start + durationMs;
        if (start <= now.getTime()) continue;
        const clash = (busy.get(s.barberId) ?? []).some((b) => b.start < end && b.end > start);
        if (clash) continue;
        const set = freeAt.get(start) ?? new Set<string>();
        set.add(s.barberId);
        freeAt.set(start, set);
      }
    }
  }

  return [...freeAt.entries()]
    .sort(([a], [b]) => a - b)
    .map(([start, ids]) => ({
      start: new Date(start).toISOString(),
      label: formatTime(new Date(start), shop.timezone),
      barberIds: barberIds.filter((id) => ids.has(id)),
    }));
}
