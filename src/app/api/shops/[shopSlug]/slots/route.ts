import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { availableSlots, bookableBarbers, bookingWindow } from "@/lib/availability";
import { isDateString } from "@/lib/time";

// GET /api/shops/:shopSlug/slots?serviceId=...&barberId=<id|any>&date=YYYY-MM-DD
export async function GET(request: NextRequest, ctx: RouteContext<"/api/shops/[shopSlug]/slots">) {
  const { shopSlug } = await ctx.params;
  const params = request.nextUrl.searchParams;
  const serviceId = params.get("serviceId") ?? "";
  const barberParam = params.get("barberId") ?? "any";
  const date = params.get("date") ?? "";

  const bad = (error: string, status = 400) => Response.json({ error }, { status });
  if (!serviceId) return bad("serviceId is required");
  if (!isDateString(date)) return bad("date must be YYYY-MM-DD");

  const shop = await prisma.shop.findUnique({
    where: { slug: shopSlug },
    select: { id: true, timezone: true },
  });
  if (!shop) return bad("Shop not found", 404);

  const window = bookingWindow(shop.timezone);
  if (date < window.first || date > window.last) return bad("date is outside the booking window");

  const service = await prisma.service.findFirst({
    where: { id: serviceId, shopId: shop.id, isActive: true },
    select: { id: true, durationMinutes: true },
  });
  if (!service) return bad("Service not found", 404);

  const barbers = await bookableBarbers(shop.id, service.id, barberParam === "any" ? null : barberParam);
  const slots = await availableSlots({
    shop,
    barberIds: barbers.map((b) => b.id),
    durationMinutes: service.durationMinutes,
    date,
  });

  return Response.json(
    { slots: slots.map(({ start, label }) => ({ start, label })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
