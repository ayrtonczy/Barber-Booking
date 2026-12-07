import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { getOwnerShop } from "@/lib/owner-session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Owner login",
  robots: { index: false },
};

export default function OwnerLoginPage({ params }: PageProps<"/[shopSlug]/admin/login">) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 font-sans text-zinc-900">
      <Suspense fallback={<div className="h-64 w-full max-w-sm animate-pulse rounded-2xl bg-zinc-200" />}>
        <Login params={params} />
      </Suspense>
    </div>
  );
}

async function Login({ params }: { params: PageProps<"/[shopSlug]/admin/login">["params"] }) {
  const { shopSlug } = await params;
  if (await getOwnerShop(shopSlug)) redirect(`/${encodeURIComponent(shopSlug)}/admin`);

  const shop = await prisma.shop.findUnique({
    where: { slug: shopSlug },
    select: { slug: true, name: true, ownerPasswordHash: true },
  });
  if (!shop) notFound();

  return (
    <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <p className="text-sm font-medium text-zinc-500">{shop.name}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Owner login</h1>
      {shop.ownerPasswordHash ? (
        <LoginForm shopSlug={shop.slug} />
      ) : (
        <p className="mt-4 text-sm text-zinc-600">The owner dashboard isn&apos;t set up for this shop yet.</p>
      )}
    </div>
  );
}
