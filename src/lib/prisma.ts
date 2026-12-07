import { PrismaLibSql } from "@prisma/adapter-libsql";
import { io } from "next/cache";
import { PrismaClient } from "@/generated/prisma/client";

function createClient() {
  const adapter = new PrismaLibSql({
    url: process.env.DATABASE_URL!,
    authToken: process.env.DATABASE_AUTH_TOKEN,
  });
  return new PrismaClient({ adapter }).$extends({
    query: {
      // With cacheComponents, Next refuses `new Date()` while prerendering.
      // Prisma calls it synchronously at the start of every query, before any
      // real IO, so a query in a Server Component would otherwise fail. `io()`
      // pauses prerendering here, and resolves immediately during real
      // requests, server actions, route handlers and "use cache" scopes.
      async $allOperations({ args, query }) {
        await io();
        return query(args);
      },
    },
  });
}

type Client = ReturnType<typeof createClient>;

// Reuse one client across hot reloads in development so we don't open a new
// connection pool every time a file changes.
const globalForPrisma = globalThis as unknown as { prisma?: Client };

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
