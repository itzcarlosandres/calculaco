import { PrismaClient } from "@prisma/client";

/**
 * Cliente Prisma único por proceso.
 *
 * En desarrollo Next.js recarga los módulos en cada cambio; sin este singleton
 * se agotan las conexiones a PostgreSQL. En producción el proceso es estable.
 */

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createClient(): PrismaClient {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["warn", "error"]
        : ["error"],
  });
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** Cierra la conexión (scripts, workers y pruebas). */
export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
