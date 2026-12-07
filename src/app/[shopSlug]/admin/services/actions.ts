"use server";

import { refresh } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireOwnerShop } from "@/lib/owner-session";
import type { ActionState } from "../types";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const fail = (message: string): ActionState => ({ status: "error", message });

/** "30", "30.5" or "30.50" -> 3050 cents, else null. */
function parsePriceCents(value: string): number | null {
  const m = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(value.replace(/[$,\s]/g, ""));
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0"));
}

/** Creates a service (no id) or updates one. Also sets which barbers offer it. */
export async function saveService(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const shop = await requireOwnerShop(str(fd, "shopSlug"));
  const id = str(fd, "id");
  const name = str(fd, "name");
  const description = str(fd, "description") || null;
  const durationMinutes = Number(str(fd, "durationMinutes"));
  const priceCents = parsePriceCents(str(fd, "price"));
  const isActive = fd.get("isActive") === "on";

  if (name.length < 1 || name.length > 60) return fail("Name must be 1–60 characters.");
  if (description && description.length > 200) return fail("Description must be under 200 characters.");
  if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 480 || durationMinutes % 5) {
    return fail("Duration must be 5–480 minutes, in steps of 5.");
  }
  if (priceCents === null) return fail("Enter a price like 30 or 30.50.");

  // The form lists this shop's active barbers only. Leave links to inactive
  // barbers untouched so reactivating one restores their services.
  const shopBarbers = await prisma.barber.findMany({ where: { shopId: shop.id, isActive: true }, select: { id: true } });
  const allowed = new Set(shopBarbers.map((b) => b.id));
  const barberIds = fd.getAll("barberIds").map(String).filter((b) => allowed.has(b));
  const barberLinks = barberIds.map((barberId) => ({ barberId }));

  const fields = { name, description, durationMinutes, priceCents, isActive };
  if (id) {
    const exists = await prisma.service.count({ where: { id, shopId: shop.id } });
    if (!exists) return fail("Service not found.");
    // One nested write, so fields and barber links change together.
    await prisma.service.update({
      where: { id, shopId: shop.id },
      data: { ...fields, barbers: { deleteMany: { barberId: { in: [...allowed] } }, create: barberLinks } },
    });
  } else {
    await prisma.service.create({ data: { ...fields, shopId: shop.id, barbers: { create: barberLinks } } });
  }

  refresh();
  return { status: "success", message: id ? "Saved." : `Added ${name}.` };
}
