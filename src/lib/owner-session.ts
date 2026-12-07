// Owner dashboard sessions: one signed, HTTP-only cookie per shop.
// Cookie value: "<expiresAtMs>.<hmac>". The HMAC covers the shop id, the
// expiry and a fingerprint of the current password hash, so changing the
// password signs every existing session out.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

const SESSION_DAYS = 7;

export type OwnerShop = {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  currency: string;
};

const shopSelect = {
  id: true,
  slug: true,
  name: true,
  timezone: true,
  currency: true,
  ownerPasswordHash: true,
} as const;

const cookieName = (shopId: string) => `owner_${shopId}`;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    throw new Error("SESSION_SECRET must be set (32+ chars). Generate one with: openssl rand -base64 32");
  }
  return s;
}

function signature(shopId: string, expiresAt: number, passwordHash: string): string {
  const fingerprint = createHash("sha256").update(passwordHash).digest("base64url").slice(0, 16);
  return createHmac("sha256", secret()).update(`${shopId}.${expiresAt}.${fingerprint}`).digest("base64url");
}

function isValid(value: string | undefined, shopId: string, passwordHash: string): boolean {
  if (!value) return false;
  const [expRaw, sig] = value.split(".");
  const expiresAt = Number(expRaw);
  if (!sig || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const expected = Buffer.from(signature(shopId, expiresAt, passwordHash));
  const actual = Buffer.from(sig);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function startOwnerSession(shop: { id: string; ownerPasswordHash: string }) {
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  (await cookies()).set(cookieName(shop.id), `${expiresAt}.${signature(shop.id, expiresAt, shop.ownerPasswordHash)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function endOwnerSession(shopId: string) {
  (await cookies()).delete(cookieName(shopId));
}

/** The shop if the request carries a valid owner session for it, else null. */
export async function getOwnerShop(shopSlug: string): Promise<OwnerShop | null> {
  const jar = await cookies();
  const shop = await prisma.shop.findUnique({ where: { slug: shopSlug }, select: shopSelect });
  if (!shop?.ownerPasswordHash) return null;
  const value = jar.get(cookieName(shop.id))?.value;
  if (!isValid(value, shop.id, shop.ownerPasswordHash)) return null;
  return { id: shop.id, slug: shop.slug, name: shop.name, timezone: shop.timezone, currency: shop.currency };
}

/**
 * Use at the top of every owner page AND every owner server action (actions
 * are reachable by direct POST). Unknown shop -> 404; not signed in -> login.
 */
export async function requireOwnerShop(shopSlug: string): Promise<OwnerShop> {
  const owner = await getOwnerShop(shopSlug);
  if (owner) return owner;
  const exists = await prisma.shop.count({ where: { slug: shopSlug } });
  if (!exists) notFound();
  redirect(`/${encodeURIComponent(shopSlug)}/admin/login`);
}
