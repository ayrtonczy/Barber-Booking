// Usage: npm run shop:password -- <shopSlug> <password>
import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/password";

async function main() {
  const [slug, password] = process.argv.slice(2);
  if (!slug || !password) {
    console.error("Usage: npm run shop:password -- <shopSlug> <password>");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }
  const prisma = new PrismaClient({ adapter: new PrismaLibSql({
    url: process.env.DATABASE_URL!,
    authToken: process.env.DATABASE_AUTH_TOKEN,
  }) });
  try {
    const { count } = await prisma.shop.updateMany({
      where: { slug },
      data: { ownerPasswordHash: await hashPassword(password) },
    });
    if (!count) {
      console.error(`No shop with slug "${slug}".`);
      process.exit(1);
    }
    console.log(`Owner password set for "${slug}". Existing owner sessions are signed out.`);
  } finally {
    await prisma.$disconnect();
  }
}

main();
