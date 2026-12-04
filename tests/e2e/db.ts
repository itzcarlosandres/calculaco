import { PrismaClient } from "@prisma/client";

import { e2eEnv } from "./env";

/**
 * Acceso de solo verificación a la base de pruebas desde los specs.
 *
 * Se usa exclusivamente para comprobar efectos que la UI no expone de forma
 * directa (por ejemplo que la mutación del panel escribió su fila de
 * `AuditLog` en la misma transacción). Nunca se usa para preparar datos: los
 * datos de los specs se crean a través de la interfaz real.
 */

let client: PrismaClient | null = null;

export function getTestDb(): PrismaClient {
  if (!client) {
    client = new PrismaClient({ datasourceUrl: e2eEnv.testDatabaseUrl });
  }
  return client;
}

export async function disconnectTestDb(): Promise<void> {
  if (client) {
    await client.$disconnect();
    client = null;
  }
}
