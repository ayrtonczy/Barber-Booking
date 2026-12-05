import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { BOOKING_WINDOW_DAYS, bookingWindow } from "@/lib/availability";
import { addDays, dateChipLabels, dayOfWeek, formatPrice } from "@/lib/time";
import { BookingFlow } from "./booking-flow";
import type { BarberOption, DayOption, ServiceOption } from "./types";

export const metadata: Metadata = {
  title: "Book an appointment",
};

export default function ShopBookingPage({ params }: PageProps<"/[shopSlug]">) {
  return (
    <div className="flex min-h-dvh flex-col bg-zinc-50 font-sans text-zinc-900">
      <Suspense fallback={<BookingSkeleton />}>
        <ShopBooking params={params} />
      </Suspense>
    </div>
  );
}

async function ShopBooking({ params }: { params: PageProps<"/[shopSlug]">["params"] }) {
  const { shopSlug } = await params;
  // Render at request time: services and "today" (for the date list) must be
  // current. Next doesn't see the SQLite query as request-time IO by itself.
  await connection();

  const shop = await prisma.shop.findUnique({
    where: { slug: shopSlug },
    include: {
      hours: { select: { dayOfWeek: true } },
      services: { where: { isActive: true }, orderBy: [{ priceCents: "asc" }, { name: "asc" }] },
      barbers: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        include: { services: { select: { serviceId: true } } },
      },
    },
  });
  if (!shop) notFound();

  const services: ServiceOption[] = shop.services.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    durationMinutes: s.durationMinutes,
    priceLabel: formatPrice(s.priceCents, shop.currency),
  }));

  const barbers: BarberOption[] = shop.barbers.map((b) => ({
    id: b.id,
    name: b.name,
    bio: b.bio,
    serviceIds: b.services.map((s) => s.serviceId),
  }));

  const openDays = new Set(shop.hours.map((h) => h.dayOfWeek));
  const { first } = bookingWindow(shop.timezone);
  const days: DayOption[] = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => {
    const date = addDays(first, i);
    return { date, ...dateChipLabels(date), closed: !openDays.has(dayOfWeek(date)) };
  });

  return (
    <BookingFlow
      shop={{ slug: shop.slug, name: shop.name }}
      services={services}
      barbers={barbers}
      days={days}
    />
  );
}

function BookingSkeleton() {
  return (
    <div className="mx-auto w-full max-w-md animate-pulse px-4 py-6" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-48 rounded bg-zinc-200" />
      <div className="mt-2 h-4 w-32 rounded bg-zinc-200" />
      <div className="mt-8 space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 rounded-2xl bg-zinc-200" />
        ))}
      </div>
    </div>
  );
}
