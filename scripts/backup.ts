import "dotenv/config";

import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

import { disconnectPrisma, prisma } from "@/lib/db";

import { assertBinaryAvailable, sha256File } from "./backup-io";
import {
  BACKUP_ROOT_DEFAULT,
  buildBackupFilename,
  describeConnection,
  formatBytes,
  IMPLEMENTED_BACKUP_KIND,
  isInsideDirectory,
  parseBackupArgs,
  parsePostgresUrl,
  parseRetentionDays,
  redactSecrets,
  selectExpiredBackups,
} from "./backup-core";

/**
 * Respaldo real de la base de datos de CalculaCO.
 *
 * Flujo:
 * 1. `pg_dump` en formato custom (sin compresión propia) hacia stdout.
 * 2. Compresión gzip en streaming hacia `BACKUP_ROOT/<archivo>.dump.gz`.
 * 3. Checksum SHA-256 y tamaño real del archivo final.
 * 4. Registro en `BackupRecord`: RUNNING → COMPLETED (o FAILED con el motivo).
 * 5. Retención: elimina archivos y registros completados más antiguos que
 *    `BACKUP_RETENTION_DAYS` (o `--retention`).
 *
 * Nunca imprime la contraseña ni la cadena de conexión completa.
 *
 * Uso:
 *   pnpm backup
 *   pnpm backup --retention 7
 *   BACKUP_RETENTION_DAYS=30 pnpm backup
 */

function log(message: string): void {
  console.log(`[backup] ${message}`);
}

function printHelp(): void {
  console.log(
    [
      "Respaldo de la base de datos de CalculaCO (pg_dump custom + gzip).",
      "",
      "Uso: pnpm backup [opciones]",
      "",
      "Opciones:",
      "  --retention <días>   Retención de esta ejecución (por defecto BACKUP_RETENTION_DAYS o 14).",
      "  --kind <tipo>        Tipo de respaldo. Implementado: DATABASE.",
      "  -h, --help           Muestra esta ayuda.",
      "",
      "Variables de entorno:",
      "  DATABASE_URL           Obligatoria.",
      "  BACKUP_ROOT            Por defecto ./storage/backups (nunca dentro de public/).",
      "  BACKUP_RETENTION_DAYS  Días de retención (por defecto 14).",
      "  PG_DUMP_BIN            Ruta o nombre del binario pg_dump (por defecto pg_dump).",
    ].join("\n"),
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type PgDumpOptions = {
  binary: string;
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  outputPath: string;
};

/**
 * Ejecuta `pg_dump -Fc` y comprime su salida con gzip en un solo paso.
 * La contraseña viaja por `PGPASSWORD`, nunca como argumento del proceso.
 */
async function dumpDatabaseToGzip(options: PgDumpOptions): Promise<void> {
  const args = [
    "--format=custom",
    "--compress=0",
    "--no-owner",
    "--no-privileges",
    "--host",
    options.host,
    "--port",
    String(options.port),
    "--username",
    options.user,
    "--dbname",
    options.database,
  ];

  const child = spawn(options.binary, args, {
    env: {
      ...process.env,
      PGPASSWORD: options.password,
      // Evita que una configuración local del cliente altere el formato.
      PGCLIENTENCODING: "UTF8",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  let stderr = "";
  child.stderr?.setEncoding("utf8");
  child.stderr?.on("data", (chunk: string) => {
    stderr += chunk;
  });

  const exit = new Promise<number>((resolveExit, rejectExit) => {
    child.once("error", rejectExit);
    child.once("close", (code) => resolveExit(code ?? 1));
  });

  try {
    await pipeline(child.stdout!, createGzip({ level: 9 }), createWriteStream(options.outputPath));
  } catch (error) {
    child.kill();
    throw new Error(`Falló la escritura del respaldo: ${errorMessage(error)}`);
  }

  const code = await exit;
  if (code !== 0) {
    throw new Error(
      `pg_dump terminó con código ${code}${stderr.trim() ? `: ${stderr.trim()}` : ""}`,
    );
  }
}

type RetentionSummary = {
  deletedFiles: number;
  deletedRecords: number;
  failedRecords: number;
};

/**
 * Aplica la retención: borra archivos y registros COMPLETED más antiguos que
 * el umbral. Un fallo al borrar un archivo no invalida el respaldo recién creado.
 */
async function applyRetention(options: {
  backupRoot: string;
  retentionDays: number;
  now: Date;
}): Promise<RetentionSummary> {
  const cutoff = new Date(
    options.now.getTime() - options.retentionDays * 24 * 60 * 60 * 1000,
  );

  const rows = await prisma.backupRecord.findMany({
    where: {
      kind: IMPLEMENTED_BACKUP_KIND,
      status: "COMPLETED",
      createdAt: { lt: cutoff },
    },
    select: {
      id: true,
      filename: true,
      storagePath: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const expired = selectExpiredBackups(rows, {
    now: options.now,
    retentionDays: options.retentionDays,
  });

  const summary: RetentionSummary = {
    deletedFiles: 0,
    deletedRecords: 0,
    failedRecords: 0,
  };

  for (const row of expired) {
    const filePath = resolve(row.storagePath || options.backupRoot, row.filename);
    if (isInsideDirectory(options.backupRoot, filePath)) {
      try {
        await rm(filePath, { force: true });
        summary.deletedFiles += 1;
      } catch (error) {
        log(
          `aviso: no fue posible eliminar ${row.filename}: ${errorMessage(error)}`,
        );
      }
    } else {
      log(
        `aviso: se omite ${row.filename} porque su ruta queda fuera de BACKUP_ROOT`,
      );
    }

    try {
      await prisma.backupRecord.delete({ where: { id: row.id } });
      summary.deletedRecords += 1;
    } catch (error) {
      summary.failedRecords += 1;
      log(
        `aviso: no fue posible eliminar el registro ${row.id}: ${errorMessage(error)}`,
      );
    }
  }

  return summary;
}

async function main(): Promise<void> {
  const args = parseBackupArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  if (args.kind !== IMPLEMENTED_BACKUP_KIND) {
    console.error(
      `[backup] El respaldo de tipo ${args.kind} todavía no está implementado. ` +
        "Solo DATABASE (pg_dump) está disponible; MEDIA/FULL quedan pendientes " +
        "y se documentan en docs/BACKUPS.md.",
    );
    process.exitCode = 2;
    return;
  }

  const databaseUrl = (process.env.DATABASE_URL ?? "").trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL es obligatoria para ejecutar el respaldo");
  }

  const connection = parsePostgresUrl(databaseUrl);
  const backupRoot = resolve(
    process.cwd(),
    (process.env.BACKUP_ROOT ?? BACKUP_ROOT_DEFAULT).trim() || BACKUP_ROOT_DEFAULT,
  );
  const retentionDays =
    args.retentionDays ??
    parseRetentionDays(process.env.BACKUP_RETENTION_DAYS, 14);
  const pgDumpBinary = (process.env.PG_DUMP_BIN ?? "pg_dump").trim() || "pg_dump";

  await assertBinaryAvailable(pgDumpBinary, "PG_DUMP_BIN");
  await mkdir(backupRoot, { recursive: true });

  const startedAt = Date.now();
  const now = new Date();
  const nonce = randomBytes(3).toString("hex");
  const filename = buildBackupFilename(connection.database, now, nonce);
  const finalPath = resolve(backupRoot, filename);
  const partialPath = `${finalPath}.partial`;

  log(`base de datos: ${describeConnection(connection)}`);
  log(`destino: ${backupRoot}`);
  log(`archivo: ${filename}`);

  const record = await prisma.backupRecord.create({
    data: {
      filename,
      kind: "DATABASE",
      status: "RUNNING",
      storagePath: finalPath,
      notes: `pg_dump formato custom + gzip (base ${connection.database})`,
    },
  });
  log(`registro BackupRecord: ${record.id} (RUNNING)`);

  let checksum = "";
  let sizeBytes = 0;

  try {
    await dumpDatabaseToGzip({
      binary: pgDumpBinary,
      host: connection.host,
      port: connection.port,
      user: connection.user,
      password: connection.password,
      database: connection.database,
      outputPath: partialPath,
    });

    await rename(partialPath, finalPath);
    checksum = await sha256File(finalPath);
    sizeBytes = (await stat(finalPath)).size;

    if (sizeBytes <= 0) {
      throw new Error("El archivo de respaldo quedó vacío");
    }

    await prisma.backupRecord.update({
      where: { id: record.id },
      data: {
        status: "COMPLETED",
        sizeBytes: BigInt(sizeBytes),
        checksum,
        finishedAt: new Date(),
      },
    });

    log(`estado: COMPLETED`);
    log(`tamaño: ${formatBytes(sizeBytes)} (${sizeBytes} bytes)`);
    log(`checksum SHA-256: ${checksum}`);
    log(`ruta final: ${finalPath}`);
  } catch (error) {
    await rm(partialPath, { force: true }).catch(() => undefined);
    await rm(finalPath, { force: true }).catch(() => undefined);

    const safeMessage = redactSecrets(errorMessage(error), [
      connection.password,
      databaseUrl,
    ]);

    await prisma.backupRecord
      .update({
        where: { id: record.id },
        data: {
          status: "FAILED",
          finishedAt: new Date(),
          notes: safeMessage.slice(0, 500),
        },
      })
      .catch(() => undefined);

    throw new Error(`El respaldo falló: ${safeMessage}`);
  }

  const retention = await applyRetention({
    backupRoot,
    retentionDays,
    now: new Date(),
  });

  log(`retención: ${retentionDays} días`);
  log(
    `retención aplicada: ${retention.deletedRecords} registro(s) y ` +
      `${retention.deletedFiles} archivo(s) eliminados` +
      (retention.failedRecords > 0
        ? `; ${retention.failedRecords} registro(s) no se pudieron borrar`
        : ""),
  );
  log(`respaldo completado en ${((Date.now() - startedAt) / 1000).toFixed(2)} s`);
}

main()
  .catch((error) => {
    console.error(`[backup] ERROR: ${errorMessage(error)}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
