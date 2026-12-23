import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

function sanitizeDatabaseUrl(raw) {
  if (!raw) return undefined;
  let url = String(raw).trim();
  if (url.startsWith("psql ")) {
    url = url.slice(5).trim();
  }
  if (
    (url.startsWith('"') && url.endsWith('"')) ||
    (url.startsWith("'") && url.endsWith("'"))
  ) {
    url = url.slice(1, -1).trim();
  }
  return url || undefined;
}

const databaseUrl = sanitizeDatabaseUrl(process.env.DATABASE_URL);

export const prisma =
  globalForPrisma.__prisma ||
  new PrismaClient({
    ...(databaseUrl ? { datasources: { db: { url: databaseUrl } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__prisma = prisma;
}

export default prisma;
