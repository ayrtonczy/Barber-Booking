"use server";

import { prisma } from "@/lib/prisma";
import { availableSlots, bookableBarbers, bookingWindow } from "@/lib/availability";
import { isAppointmentOverlapError } from "@/lib/db-errors";
import { formatDateTime, formatPrice, localDate } from "@/lib/time";
import type { BookingState } from "./types";

/** Keep a leading "+", drop everything else that isn't a digit. */
function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  return (trimmed.startsWith("+") ? "+" : "") + trimmed.replace(/\D/g, "");
}

const str = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function bookAppointment(_prev: BookingState, formData: FormData): Promise<BookingState> {
  const shopSlug = str(formData, "shopSlug");
  const serviceId = str(formData, "serviceId");
  const barberParam = str(formData, "barberId");
  const startIso = str(formData, "start");
  const name = str(formData, "name");
  const phone = normalizePhone(str(formData, "phone"));

  const fieldErrors: { name?: string; phone?: string } = {};
  if (name.length < 2 || name.length > 80) fieldErrors.name = "Enter your name (2–80 characters).";
  const digits = phone.replace(/\D/g, "").length;
  if (digits < 7 || digits > 15) fieldErrors.phone = "Enter a valid phone number.";
  if (fieldErrors.name || fieldErrors.phone) {
    return { status: "error", code: "invalid", message: "Please check your details.", fieldErrors };
  }

  const start = new Date(startIso);
  if (!serviceId || !barberParam || Number.isNaN(start.getTime())) {
    return { status: "error", code: "invalid", message: "Something is missing. Please start again." };
  }

  const shop = await prisma.shop.findUnique({
    where: { slug: shopSlug },
    select: { id: true, timezone: true, currency: true },
  });
  const service = shop
    ? await prisma.service.findFirst({ where: { id: serviceId, shopId: shop.id, isActive: true } })
    : null;
  if (!shop || !service) {
    return { status: "error", code: "not_found", message: "This service is no longer available." };
  }

  // Re-check the slot on the server. Never trust the time the client sent.
  const date = localDate(start, shop.timezone);
  const window = bookingWindow(shop.timezone);
  const barbers = await bookableBarbers(shop.id, service.id, barberParam === "any" ? null : barberParam);
  const slot =
    date >= window.first && date <= window.last
      ? (await availableSlots({ shop, barberIds: barbers.map((b) => b.id), durationMinutes: service.durationMinutes, date }))
          .find((s) => s.start === start.toISOString())
      : undefined;

  const slotTaken: BookingState = {
    status: "error",
    code: "slot_taken",
    message: "Sorry, that time was just taken. Please pick another.",
  };
  if (!slot) return slotTaken;

  // Same phone in the same shop = same customer. Don't overwrite the stored
  // name, so a booking can't rename someone else's customer record.
  const customer = await prisma.customer.upsert({
    where: { shopId_phone: { shopId: shop.id, phone } },
    create: { shopId: shop.id, name, phone },
    update: {},
  });

  // With "Any available", try each free barber in turn. The overlap trigger
  // is the final guard if someone else books the same barber in between.
  for (const barberId of slot.barberIds) {
    try {
      await prisma.appointment.create({
        data: {
          shopId: shop.id,
          barberId,
          serviceId: service.id,
          customerId: customer.id,
          startTime: start,
          endTime: new Date(start.getTime() + service.durationMinutes * 60_000),
          status: "CONFIRMED",
          priceCents: service.priceCents,
          durationMinutes: service.durationMinutes,
        },
      });
      return {
        status: "success",
        booking: {
          serviceName: service.name,
          barberName: barbers.find((b) => b.id === barberId)!.name,
          whenLabel: formatDateTime(start, shop.timezone),
          priceLabel: formatPrice(service.priceCents, shop.currency),
        },
      };
    } catch (e) {
      if (isAppointmentOverlapError(e)) continue;
      throw e;
    }
  }
  return slotTaken;
}
