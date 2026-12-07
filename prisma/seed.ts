import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/password";

const DEMO_OWNER_PASSWORD = "demo-owner";

const prisma = new PrismaClient({
  adapter: new PrismaLibSql({
    url: process.env.DATABASE_URL!,
    authToken: process.env.DATABASE_AUTH_TOKEN,
  }),
});

const h = (hour: number, minute = 0) => hour * 60 + minute; // minute-of-day
const WEEKDAYS = [1, 2, 3, 4, 5]; // Mon-Fri
const SATURDAY = 6;

async function main() {
  // Idempotent: wipe the demo shop (cascades to all its rows) and rebuild it.
  await prisma.shop.deleteMany({ where: { slug: "demo" } });

  const shop = await prisma.shop.create({
    data: {
      slug: "demo",
      name: "Demo Barbers",
      timezone: "America/New_York",
      currency: "USD",
      // Local development only. Change with: npm run shop:password -- demo <new password>
      ownerPasswordHash: await hashPassword(DEMO_OWNER_PASSWORD),
      hours: {
        create: [
          ...WEEKDAYS.map((d) => ({ dayOfWeek: d, openMinute: h(9), closeMinute: h(19) })),
          { dayOfWeek: SATURDAY, openMinute: h(9), closeMinute: h(17) },
        ],
      },
    },
  });

  const [alex, sam] = await Promise.all(
    [
      { name: "Alex Rivera", bio: "Skin fades and beard work." },
      { name: "Sam Okafor", bio: "Classic cuts and hot-towel shaves." },
    ].map((b) => prisma.barber.create({ data: { ...b, shopId: shop.id } })),
  );

  // Alex: Mon-Fri 9-17. Sam: Tue-Sat 11-19 (Sat 9-17), with a lunch break on weekdays.
  await prisma.barberSchedule.createMany({
    data: [
      ...WEEKDAYS.map((d) => ({
        shopId: shop.id, barberId: alex.id, dayOfWeek: d, startMinute: h(9), endMinute: h(17),
      })),
      ...[2, 3, 4, 5].flatMap((d) => [
        { shopId: shop.id, barberId: sam.id, dayOfWeek: d, startMinute: h(11), endMinute: h(14) },
        { shopId: shop.id, barberId: sam.id, dayOfWeek: d, startMinute: h(15), endMinute: h(19) },
      ]),
      { shopId: shop.id, barberId: sam.id, dayOfWeek: SATURDAY, startMinute: h(9), endMinute: h(17) },
    ],
  });

  const [haircut, beard, shave] = await Promise.all(
    [
      { name: "Haircut", durationMinutes: 30, priceCents: 3000 },
      { name: "Beard trim", durationMinutes: 15, priceCents: 1500 },
      { name: "Hot-towel shave", durationMinutes: 45, priceCents: 4000 },
    ].map((s) => prisma.service.create({ data: { ...s, shopId: shop.id } })),
  );

  await prisma.barberService.createMany({
    data: [
      { shopId: shop.id, barberId: alex.id, serviceId: haircut.id },
      { shopId: shop.id, barberId: alex.id, serviceId: beard.id },
      { shopId: shop.id, barberId: sam.id, serviceId: haircut.id },
      { shopId: shop.id, barberId: sam.id, serviceId: shave.id },
    ],
  });

  const customer = await prisma.customer.create({
    data: { shopId: shop.id, name: "Jordan Lee", email: "jordan@example.com", phone: "+15555550100" },
  });

  // Tue 5 Jan 2027, 10:00 New York time (EST, UTC-5) = 15:00 UTC.
  const startTime = new Date("2027-01-05T15:00:00Z");
  await prisma.appointment.create({
    data: {
      shopId: shop.id,
      barberId: alex.id,
      serviceId: haircut.id,
      customerId: customer.id,
      startTime,
      endTime: new Date(startTime.getTime() + haircut.durationMinutes * 60_000),
      status: "CONFIRMED",
      priceCents: haircut.priceCents,
      durationMinutes: haircut.durationMinutes,
    },
  });

  console.log(`Seeded shop "${shop.slug}" (${shop.id})`);
  console.log(`Owner dashboard: /${shop.slug}/admin (password: ${DEMO_OWNER_PASSWORD})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
