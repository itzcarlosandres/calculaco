import "dotenv/config";

import { createReadStream, createWriteStream } from "node:fs";
import type { Stats } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";

import { disconnectPrisma, prisma } from "@/lib/db";

import { assertBinaryAvailable, runCommand, sha256File } from "./backup-io";
import {
  BACKUP_ROOT_DEFAULT,
  describeConnection,
  parsePostgresUrl,
  parseRestoreArgs,
  resolveBackupFileInsideRoot,
} from "./backup-core";

/**
 * Restauración protegida de un respaldo de CalculaCO.
 *
 * Salvaguardas:
 * - Exige `--yes` explícito: sin él no toca la base de datos.
 * - El archivo debe existir y estar dentro de `BACKUP_ROOT`.
 * - Verifica el checksum SHA-256 (del registro `BackupRecord` o de `--checksum`).
 * - Descomprime a un archivo temporal y ejecuta `pg_restore --list` antes de
 *   restaurar; si el archivo no es un volcado válido, aborta.
 * - `--database-url` permite restaurar en una base aparte (ensayos de
 *   restauración) sin tocar la base de datos de la aplicación.
 *
 * Uso:
 *   pnpm restore --file storage/backups/calculaco_dev-20261203-225210-ab12cd.dump.gz --yes
 *   pnpm restore --file ... --yes --database-url postgresql://.../calculaco_restore_test
 */

function log(message: string): void {
  console.log(`[restore] ${message}`);
}

function printHelp(): void {
  console.log(
    [
      "Restauración de un respaldo de CalculaCO (pg_restore).",
      "",
      "Uso: pnpm restore --file <archivo.dump.gz> --yes [opciones]",
      "",
      "Opciones:",
      "  --file <ruta>          Obligatoria. Ruta relativa a BACKUP_ROOT o absoluta dentro de él.",
      "  --yes, -y              Obligatoria. Confirma que se sobrescribirá la base de datos destino.",
      "  --checksum <sha256>    Checksum esperado (por defecto, el guardado en BackupRecord).",
      "  --database-url <url>   Base destino alternativa; por defecto DATABASE_URL.",
      "  -h, --help             Muestra esta ayuda.",
      "",
      "ADVERTENCIA: la restauración usa --clean --if-exists y elimina los objetos",
      "de la base destino antes de recrearlos. Verifica el destino antes de usarla.",
    ].join("\n"),
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function countArchiveEntries(listOutput: string): number {
  return listOutput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith(";")).length;
}

async function main(): Promise<void> {
  const args = parseRestoreArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  if (!args.file) {
    console.error("[restore] Falta --file. Usa `pnpm restore --help` para ver el uso.");
    process.exitCode = 2;
    return;
  }

  if (!args.yes) {
    console.error(
      "[restore] Restauración bloqueada: falta --yes. La operación sobrescribe " +
        "la base de datos destino.",
    );
    process.exitCode = 2;
    return;
  }

  const backupRoot = resolve(
    process.cwd(),
    (process.env.BACKUP_ROOT ?? BACKUP_ROOT_DEFAULT).trim() || BACKUP_ROOT_DEFAULT,
  );
  const filePath = resolveBackupFileInsideRoot(args.file, backupRoot);

  let fileStat: Stats;
  try {
    fileStat = await stat(filePath);
  } catch {
    throw new Error(`El archivo de respaldo no existe o no es accesible: ${filePath}`);
  }
  if (!fileStat.isFile()) {
    throw new Error(`El respaldo no es un archivo: ${filePath}`);
  }

  const filename = basename(filePath);
  const record = await prisma.backupRecord.findUnique({ where: { filename } });

  const expectedChecksum =
    args.checksum ??
    (record?.checksum ? record.checksum.toLowerCase() : null);

  if (!expectedChecksum) {
    throw new Error(
      "No hay checksum registrado para este archivo. Pasa --checksum <sha256> " +
        "o usa un respaldo creado por `pnpm backup`.",
    );
  }

  const actualChecksum = await sha256File(filePath);
  if (actualChecksum !== expectedChecksum) {
    throw new Error(
      `El checksum no coincide: esperado ${expectedChecksum}, calculado ${actualChecksum}. ` +
        "El archivo está alterado o incompleto; se aborta la restauración.",
    );
  }

  if (record && record.status !== "COMPLETED") {
    log(
      `aviso: el registro ${record.id} está en estado ${record.status}; ` +
        "se continúa porque el checksum coincide.",
    );
  }

  const databaseUrl = (args.databaseUrl ?? process.env.DATABASE_URL ?? "").trim();
  if (!databaseUrl) {
    throw new Error(
      "No hay base de datos destino: define DATABASE_URL o pasa --database-url",
    );
  }
  const target = parsePostgresUrl(databaseUrl);

  const pgRestoreBinary =
    (process.env.PG_RESTORE_BIN ?? "pg_restore").trim() || "pg_restore";
  await assertBinaryAvailable(pgRestoreBinary, "PG_RESTORE_BIN");

  const startedAt = Date.now();

  log(`archivo: ${filePath}`);
  log(`checksum SHA-256 verificado: ${actualChecksum}`);
  log(`base destino: ${describeConnection(target)}`);
  log(
    "ADVERTENCIA: pg_restore --clean --if-exists elimina y recrea los objetos de la base destino.",
  );

  const tempDir = await mkdtemp(join(tmpdir(), "calculaco-restore-"));
  const tempDump = join(tempDir, "restore.dump");

  try {
    await pipeline(
      createReadStream(filePath),
      createGunzip(),
      createWriteStream(tempDump),
    );

    const list = await runCommand(pgRestoreBinary, ["--list", tempDump], {
      errorLabel: "pg_restore --list",
    });
    const entries = countArchiveEntries(list.stdout);
    if (entries === 0) {
      throw new Error(
        "El archivo descomprimido no contiene entradas de archivo válidas de pg_restore",
      );
    }
    log(`archivo válido: ${entries} entrada(s) listadas por pg_restore --list`);

    const restore = await runCommand(
      pgRestoreBinary,
      [
        "--clean",
        "--if-exists",
        "--exit-on-error",
        "--no-owner",
        "--no-privileges",
        "--host",
        target.host,
        "--port",
        String(target.port),
        "--username",
        target.user,
        "--dbname",
        target.database,
        tempDump,
      ],
      {
        env: {
          ...process.env,
          PGPASSWORD: target.password,
          PGCLIENTENCODING: "UTF8",
        },
        errorLabel: "pg_restore",
      },
    );

    if (restore.stderr.trim()) {
      log(`pg_restore: ${restore.stderr.trim().slice(0, 2000)}`);
    }

    try {
      await prisma.auditLog.create({
        data: {
          actorEmail: "system:restore",
          action: "backup.restore",
          resourceType: "BackupRecord",
          resourceId: record?.id ?? null,
          after: {
            filename,
            checksum: actualChecksum,
            database: target.database,
            host: target.host,
            entries,
          },
        },
      });
    } catch (auditError) {
      log(`aviso: no fue posible registrar la auditoría: ${errorMessage(auditError)}`);
    }

    log(`restauración completada: ${entries} entrada(s)`);
    log(`tiempo: ${((Date.now() - startedAt) / 1000).toFixed(2)} s`);
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

main()
  .catch((error) => {
    console.error(`[restore] ERROR: ${errorMessage(error)}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
