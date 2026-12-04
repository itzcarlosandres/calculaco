import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";

/**
 * `globalTeardown` de Playwright: deja la base de pruebas limpia.
 *
 * Los specs de administración crean categorías/calculadoras con prefijo `e2e-`
 * y el login genera sesiones e intentos de acceso. Si la ejecución se corta a
 * medias, `scripts/setup-test-db.mjs` los borra al inicio de la siguiente
 * corrida; este teardown además los elimina al terminar, para que la base quede
 * siempre en el estado del seed.
 */
export default async function globalTeardown(): Promise<void> {
  dotenv.config({ path: `${process.cwd()}/.env`, quiet: true });

  const url = process.env.TEST_DATABASE_URL?.trim();
  if (!url) {
    // El globalSetup ya habría fallado; no se rompe el teardown por esto.
    console.warn("[e2e] sin TEST_DATABASE_URL: no se limpia la base de pruebas");
    return;
  }

  const prisma = new PrismaClient({ datasourceUrl: url });

  try {
    const calculators = await prisma.calculator.deleteMany({
      where: { slug: { startsWith: "e2e-" } },
    });
    const categories = await prisma.category.deleteMany({
      where: { slug: { startsWith: "e2e-" } },
    });
    const audits = await prisma.auditLog.deleteMany({
      where: { resourceId: { startsWith: "e2e-" } },
    });
    const sessions = await prisma.session.deleteMany({});

    console.log(
      `[e2e] limpieza final: ${calculators.count} calculadoras e2e, ` +
        `${categories.count} categorías e2e, ${audits.count} auditorías e2e, ` +
        `${sessions.count} sesiones`,
    );
  } catch (error) {
    // Un fallo de limpieza no debe ocultar el resultado real de los tests.
    console.warn(
      `[e2e] no se pudo limpiar la base de pruebas: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  } finally {
    await prisma.$disconnect();
  }
}
