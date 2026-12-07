import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireOwnerShop } from "@/lib/owner-session";
import { AdminHeader } from "../admin-header";
import { ServiceForm, type EditableService } from "./service-form";

export const metadata: Metadata = {
  title: "Services",
  robots: { index: false },
};

export default function ServicesPage({ params }: PageProps<"/[shopSlug]/admin/services">) {
  return (
    <div className="min-h-dvh bg-zinc-50 font-sans text-zinc-900">
      <Suspense
        fallback={
          <div className="mx-auto max-w-3xl animate-pulse space-y-3 px-4 py-6">
            <div className="h-7 w-40 rounded bg-zinc-200" />
            <div className="h-40 rounded-2xl bg-zinc-200" />
            <div className="h-40 rounded-2xl bg-zinc-200" />
          </div>
        }
      >
        <Services params={params} />
      </Suspense>
    </div>
  );
}

async function Services({ params }: { params: PageProps<"/[shopSlug]/admin/services">["params"] }) {
  const { shopSlug } = await params;
  const shop = await requireOwnerShop(shopSlug);

  const [services, barbers] = await Promise.all([
    prisma.service.findMany({
      where: { shopId: shop.id },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: {
        barbers: { select: { barberId: true } },
        _count: {
          select: {
            appointments: { where: { status: { in: ["PENDING", "CONFIRMED"] }, startTime: { gt: new Date() } } },
          },
        },
      },
    }),
    prisma.barber.findMany({
      where: { shopId: shop.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const editable: EditableService[] = services.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    durationMinutes: s.durationMinutes,
    price: (s.priceCents / 100).toFixed(2),
    isActive: s.isActive,
    barberIds: s.barbers.map((b) => b.barberId),
    upcomingCount: s._count.appointments,
  }));

  return (
    <>
      <AdminHeader shop={shop} active="services" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Services</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Untick &ldquo;Bookable online&rdquo; to hide a service from customers. Past appointments keep it.
          </p>
        </div>

        {editable.map((s) => (
          <ServiceForm key={s.id} shopSlug={shop.slug} service={s} barbers={barbers} currency={shop.currency} />
        ))}

        <section className="pt-4">
          <h2 className="mb-2 text-sm font-semibold text-zinc-600">Add a service</h2>
          <ServiceForm shopSlug={shop.slug} barbers={barbers} currency={shop.currency} />
        </section>
      </main>
    </>
  );
}
