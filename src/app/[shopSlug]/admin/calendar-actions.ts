"use server";

import { refresh } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireOwnerShop } from "@/lib/owner-session";
import { gapsBetween, mergeIntervals, subtractInterval, type Interval } from "@/lib/intervals";
import {
  dayOfWeek,
  formatMinutes,
  isDateString,
  localDate,
  minutesIntoDay,
  parseTimeOfDay,
  zonedTimeToUtc,
} from "@/lib/time";
import type { ActionState } from "./types";

const ACTIVE = ["PENDING", "CONFIRMED"] as const;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const fail = (message: string): ActionState => ({ status: "error", message });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Replace a barber's schedule rows for one weekday with `intervals`. */
function replaceWeekday(shopId: string, barberId: string, dow: number, intervals: Interval[]) {
  return prisma.$transaction([
    prisma.barberSchedule.deleteMany({ where: { shopId, barberId, dayOfWeek: dow } }),
    prisma.barberSchedule.createMany({
      data: intervals.map((i) => ({ shopId, barberId, dayOfWeek: dow, startMinute: i.start, endMinute: i.end })),
    }),
  ]);
}

export async function blockTime(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const shop = await requireOwnerShop(str(fd, "shopSlug"));
  const date = str(fd, "date");
  const start = parseTimeOfDay(str(fd, "start"));
  const end = parseTimeOfDay(str(fd, "end"));
  const reason = str(fd, "reason").slice(0, 100) || null;
  const weekly = str(fd, "repeat") === "weekly";

  if (!isDateString(date)) return fail("Invalid date.");
  if (start === null || end === null) return fail("Enter a start and end time.");
  if (end <= start) return fail("End time must be after start time.");

  const barber = await prisma.barber.findFirst({
    where: { id: str(fd, "barberId"), shopId: shop.id },
    select: { id: true, name: true },
  });
  if (!barber) return fail("Choose a barber.");

  const range = `${formatMinutes(start)}–${formatMinutes(end)}`;

  if (!weekly) {
    const startsAt = zonedTimeToUtc(date, start, shop.timezone);
    const endsAt = zonedTimeToUtc(date, end, shop.timezone);
    const clashes = await prisma.appointment.count({
      where: { barberId: barber.id, status: { in: [...ACTIVE] }, startTime: { lt: endsAt }, endTime: { gt: startsAt } },
    });
    if (clashes) {
      return fail(`${barber.name} has ${plural(clashes, "appointment")} in that time. Move or cancel them first.`);
    }
    await prisma.barberTimeOff.create({
      data: { shopId: shop.id, barberId: barber.id, startsAt, endsAt, reason },
    });
    refresh();
    return { status: "success", message: `Blocked ${range} for ${barber.name}.` };
  }

  // Weekly: cut the range out of the barber's schedule for this weekday.
  const dow = dayOfWeek(date);
  const rows = await prisma.barberSchedule.findMany({ where: { barberId: barber.id, dayOfWeek: dow } });
  const current = mergeIntervals(rows.map((r) => ({ start: r.startMinute, end: r.endMinute })));
  const next = subtractInterval(current, { start, end });
  if (JSON.stringify(next) === JSON.stringify(current)) {
    return fail(`${barber.name} doesn't work then on ${WEEKDAYS[dow]}s.`);
  }

  // Refuse if any upcoming appointment on this weekday falls in the break.
  const upcoming = await prisma.appointment.findMany({
    where: { barberId: barber.id, status: { in: [...ACTIVE] }, endTime: { gt: new Date() } },
    select: { startTime: true, endTime: true },
  });
  const clashes = upcoming.filter((a) => {
    const day = localDate(a.startTime, shop.timezone);
    if (dayOfWeek(day) !== dow) return false;
    const s = minutesIntoDay(a.startTime, day, shop.timezone);
    const e = minutesIntoDay(a.endTime, day, shop.timezone);
    return s < end && e > start;
  }).length;
  if (clashes) {
    return fail(
      `${barber.name} has ${plural(clashes, "upcoming appointment")} on ${WEEKDAYS[dow]}s in that time. Move or cancel them first.`,
    );
  }

  await replaceWeekday(shop.id, barber.id, dow, next);
  refresh();
  return { status: "success", message: `${barber.name} now has a break every ${WEEKDAYS[dow]}, ${range}.` };
}

export async function removeTimeOff(fd: FormData): Promise<void> {
  const shop = await requireOwnerShop(str(fd, "shopSlug"));
  await prisma.barberTimeOff.deleteMany({ where: { id: str(fd, "id"), shopId: shop.id } });
  refresh();
}

/** Closes a gap in a barber's weekly schedule, making that time bookable again. */
export async function removeWeeklyBreak(fd: FormData): Promise<void> {
  const shop = await requireOwnerShop(str(fd, "shopSlug"));
  const barberId = str(fd, "barberId");
  const dow = Number(str(fd, "dayOfWeek"));
  const start = Number(str(fd, "start"));
  const end = Number(str(fd, "end"));

  const rows = await prisma.barberSchedule.findMany({ where: { shopId: shop.id, barberId, dayOfWeek: dow } });
  const current = mergeIntervals(rows.map((r) => ({ start: r.startMinute, end: r.endMinute })));
  // Only close a gap that really exists, so this can't extend working hours.
  if (!gapsBetween(current).some((g) => g.start === start && g.end === end)) return;

  await replaceWeekday(shop.id, barberId, dow, mergeIntervals([...current, { start, end }]));
  refresh();
}
