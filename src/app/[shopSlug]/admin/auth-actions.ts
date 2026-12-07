"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { endOwnerSession, startOwnerSession } from "@/lib/owner-session";
import type { ActionState } from "./types";

// Basic brute-force guard: after MAX_FAILURES wrong passwords for a shop,
// refuse logins for LOCK_MS. In-memory, so it is per server process and
// resets on restart. Use a shared store (e.g. Redis) when running several.
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; first: number }>();

function isLocked(shopId: string): boolean {
  const f = failures.get(shopId);
  if (!f) return false;
  if (Date.now() - f.first > LOCK_MS) {
    failures.delete(shopId);
    return false;
  }
  return f.count >= MAX_FAILURES;
}

function recordFailure(shopId: string) {
  const f = failures.get(shopId);
  if (!f || Date.now() - f.first > LOCK_MS) failures.set(shopId, { count: 1, first: Date.now() });
  else f.count++;
}

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const slug = String(formData.get("shopSlug") ?? "");
  const password = String(formData.get("password") ?? "");

  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { id: true, ownerPasswordHash: true },
  });
  if (!shop?.ownerPasswordHash) return { status: "error", message: "Wrong password." };
  if (isLocked(shop.id)) {
    return { status: "error", message: "Too many attempts. Try again in 15 minutes." };
  }
  if (!(await verifyPassword(password, shop.ownerPasswordHash))) {
    recordFailure(shop.id);
    return { status: "error", message: "Wrong password." };
  }

  failures.delete(shop.id);
  await startOwnerSession({ id: shop.id, ownerPasswordHash: shop.ownerPasswordHash });
  redirect(`/${encodeURIComponent(slug)}/admin`);
}

export async function logout(formData: FormData): Promise<void> {
  const slug = String(formData.get("shopSlug") ?? "");
  const shop = await prisma.shop.findUnique({ where: { slug }, select: { id: true } });
  if (shop) await endOwnerSession(shop.id);
  redirect(`/${encodeURIComponent(slug)}/admin/login`);
}
