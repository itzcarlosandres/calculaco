import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

/**
 * Health check para Docker/Compose y monitoreo.
 *
 * Comprueba: proceso vivo, conexión a PostgreSQL y último latido del worker de
 * IA (que escribe `worker.lastHeartbeatAt` en SiteSetting). Devuelve 503 si la
 * base de datos no responde.
 */

export const dynamic = "force-dynamic";

const WORKER_STALE_MS = 5 * 60 * 1000;

export async function GET() {
  const startedAt = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;

    const heartbeat = await prisma.siteSetting.findUnique({
      where: { key: "worker.lastHeartbeatAt" },
    });

    const heartbeatValue =
      heartbeat && typeof heartbeat.value === "string" ? heartbeat.value : null;
    const heartbeatAt = heartbeatValue ? new Date(heartbeatValue) : null;
    const workerAlive = heartbeatAt
      ? Date.now() - heartbeatAt.getTime() < WORKER_STALE_MS
      : false;

    return NextResponse.json(
      {
        status: "ok",
        service: "calculaco-web",
        database: "ok",
        worker: workerAlive ? "ok" : "sin-latido",
        workerLastHeartbeatAt: heartbeatAt?.toISOString() ?? null,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    logger.error("Health check falló", {
      error: error instanceof Error ? error.message : String(error),
    });

    return NextResponse.json(
      {
        status: "error",
        service: "calculaco-web",
        database: "error",
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
