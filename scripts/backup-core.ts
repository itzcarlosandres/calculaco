import { createHash } from "node:crypto";
import { isAbsolute, relative, resolve, sep } from "node:path";

/**
 * Funciones puras compartidas por `scripts/backup.ts` y `scripts/restore.ts`.
 *
 * Reglas:
 * - Sin Prisma, sin red y sin efectos secundarios: se pueden ejecutar en
 *   pruebas unitarias (tests/unit/scripts/backup.test.ts).
 * - Nada de contraseñas en cadenas de log: `describeConnection()` y
 *   `redactConnectionString()` existen justamente para eso.
 */

/** Retención por defecto de respaldos: 14 días. */
export const DEFAULT_BACKUP_RETENTION_DAYS = 14;

/** Límite superior de retención aceptado por CLI (10 años). */
export const MAX_BACKUP_RETENTION_DAYS = 3650;

/** Directorio por defecto de respaldos (fuera de `public/`). */
export const BACKUP_ROOT_DEFAULT = "./storage/backups";

export const BACKUP_KINDS = ["DATABASE", "MEDIA", "FULL"] as const;

export type BackupKindName = (typeof BACKUP_KINDS)[number];

/** Un tipo de respaldo implementado por este script. */
export const IMPLEMENTED_BACKUP_KIND: BackupKindName = "DATABASE";

export type PostgresConnection = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  sslMode: string | null;
};

type BackupArgs = {
  help: boolean;
  kind: BackupKindName;
  /** `null` = usar BACKUP_RETENTION_DAYS del entorno o el valor por defecto. */
  retentionDays: number | null;
};

type RestoreArgs = {
  help: boolean;
  yes: boolean;
  file: string | null;
  checksum: string | null;
  databaseUrl: string | null;
};

/** SHA-256 en hexadecimal minúsculas. */
export function sha256Hex(input: string | Buffer | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Marca temporal UTC apta para nombres de archivo: `20261203-225210`. */
export function utcFileTimestamp(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return [
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`,
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`,
  ].join("-");
}

/** Normaliza una parte de nombre de archivo (sin rutas ni caracteres raros). */
export function sanitizeFilenamePart(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "_")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 60);
  return cleaned.length > 0 ? cleaned : "database";
}

/**
 * Nombre único del archivo de respaldo:
 * `calculaco_dev-20261203-225210-1a2b3c.dump.gz`.
 */
export function buildBackupFilename(
  database: string,
  date: Date,
  nonce?: string,
): string {
  const base = sanitizeFilenamePart(database);
  const suffix = nonce ? `-${sanitizeFilenamePart(nonce)}` : "";
  return `${base}-${utcFileTimestamp(date)}${suffix}.dump.gz`;
}

/** Interpreta `DATABASE_URL` sin exponer la contraseña fuera del proceso. */
export function parsePostgresUrl(raw: string): PostgresConnection {
  const value = raw.trim();
  if (!value) {
    throw new Error("DATABASE_URL está vacía");
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("DATABASE_URL no es una URL válida");
  }

  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error(
      `DATABASE_URL debe usar el esquema postgresql:// (recibido ${url.protocol}//)`,
    );
  }

  const database = decodeURIComponent(url.pathname.replace(/^\/+/, "")).trim();
  if (!database) {
    throw new Error("DATABASE_URL no incluye el nombre de la base de datos");
  }

  const user = decodeURIComponent(url.username);
  if (!user) {
    throw new Error("DATABASE_URL no incluye el usuario de PostgreSQL");
  }

  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`DATABASE_URL incluye un puerto no válido: ${url.port}`);
  }

  const host = url.hostname || "127.0.0.1";

  return {
    host,
    port,
    user,
    password: decodeURIComponent(url.password),
    database,
    sslMode: url.searchParams.get("sslmode"),
  };
}

/** Cadena de conexión con la contraseña enmascarada, solo para logs. */
export function redactConnectionString(raw: string): string {
  try {
    const url = new URL(raw.trim());
    const protocol = url.protocol.replace(/:$/, "");
    const user = decodeURIComponent(url.username) || "usuario";
    const host = url.hostname || "127.0.0.1";
    const port = url.port ? `:${url.port}` : "";
    const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    return `${protocol}://${user}:***@${host}${port}/${database}`;
  } catch {
    return "[DATABASE_URL inválida]";
  }
}

/** Destino legible sin credenciales: `postgres@127.0.0.1:5432/calculaco_dev`. */
export function describeConnection(connection: PostgresConnection): string {
  return `${connection.user}@${connection.host}:${connection.port}/${connection.database}`;
}

/**
 * Valida la retención en días. Acepta `undefined`/vacío para usar el valor por
 * defecto; rechaza cero, negativos, decimales y texto.
 */
export function parseRetentionDays(
  value: string | undefined | null,
  fallback: number = DEFAULT_BACKUP_RETENTION_DAYS,
): number {
  const raw = (value ?? "").trim();
  if (raw.length === 0) {
    return fallback;
  }
  if (!/^\d+$/.test(raw)) {
    throw new Error(
      `Retención inválida "${raw}": debe ser un número entero de días entre 1 y ${MAX_BACKUP_RETENTION_DAYS}`,
    );
  }
  const days = Number(raw);
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_BACKUP_RETENTION_DAYS) {
    throw new Error(
      `Retención inválida "${raw}": debe estar entre 1 y ${MAX_BACKUP_RETENTION_DAYS} días`,
    );
  }
  return days;
}

/** Verdadero si `child` está dentro de `parent` (o es el mismo directorio). */
export function isInsideDirectory(parent: string, child: string): boolean {
  const relationship = relative(resolve(parent), resolve(child));
  if (relationship === "") return true;
  if (isAbsolute(relationship)) return false;
  return relationship !== ".." && !relationship.startsWith(`..${sep}`);
}

/**
 * Resuelve y valida `BACKUP_ROOT`: nunca dentro de `public/`, porque ahí todo
 * es servido por HTTP sin control de acceso.
 */
export function assertBackupRootSafe(
  backupRoot: string,
  cwd: string = process.cwd(),
): string {
  const resolvedRoot = resolve(cwd, backupRoot);
  const publicDir = resolve(cwd, "public");
  if (isInsideDirectory(publicDir, resolvedRoot)) {
    throw new Error(
      `BACKUP_ROOT no puede estar dentro de public/: ${resolvedRoot}. Usa, por ejemplo, ${BACKUP_ROOT_DEFAULT} o una ruta absoluta fuera del proyecto.`,
    );
  }
  return resolvedRoot;
}

/**
 * Resuelve un archivo de respaldo y exige que quede dentro de `BACKUP_ROOT`.
 * Evita que un `--file` arbitrario lea o escriba fuera del directorio previsto.
 */
export function resolveBackupFileInsideRoot(
  file: string,
  backupRoot: string,
): string {
  const resolvedRoot = resolve(backupRoot);
  const trimmed = file.trim();
  if (!trimmed) {
    throw new Error("Falta la ruta del archivo de respaldo");
  }
  const candidate = isAbsolute(trimmed)
    ? resolve(trimmed)
    : resolve(resolvedRoot, trimmed);
  if (!isInsideDirectory(resolvedRoot, candidate)) {
    throw new Error(
      `El archivo de respaldo debe estar dentro de BACKUP_ROOT (${resolvedRoot}); recibido: ${candidate}`,
    );
  }
  return candidate;
}

export type BackupRetentionCandidate = {
  createdAt: Date;
};

/** Selecciona los respaldos que ya superaron la retención configurada. */
export function selectExpiredBackups<T extends BackupRetentionCandidate>(
  backups: readonly T[],
  options: { now: Date; retentionDays: number },
): T[] {
  const { now, retentionDays } = options;
  if (!Number.isInteger(retentionDays) || retentionDays < 1) {
    throw new Error(
      `La retención debe ser un entero positivo de días (recibido ${retentionDays})`,
    );
  }
  const cutoff = now.getTime() - retentionDays * 24 * 60 * 60 * 1000;
  return backups.filter((backup) => backup.createdAt.getTime() < cutoff);
}

/**
 * Elimina de un mensaje cualquier secreto conocido (contraseña, cadena de
 * conexión completa) antes de escribirlo en logs o en `BackupRecord.notes`.
 */
export function redactSecrets(message: string, secrets: readonly string[]): string {
  let output = message;
  for (const secret of secrets) {
    const value = secret.trim();
    if (value.length >= 4) {
      output = output.split(value).join("[redactado]");
    }
  }
  return output;
}

/** Tamaño legible en unidades binarias (B, KB, MB, GB, TB). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    throw new Error(`Tamaño inválido: ${bytes}`);
  }
  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return unit === 0 ? `${value} B` : `${value.toFixed(1)} ${units[unit]}`;
}

function readOptionValue(
  argv: readonly string[],
  index: number,
  inline: string | undefined,
  flag: string,
): { value: string; nextIndex: number } {
  if (inline !== undefined) {
    return { value: inline, nextIndex: index };
  }
  const next = argv[index + 1];
  if (next === undefined || next.startsWith("--")) {
    throw new Error(`Falta el valor de ${flag}`);
  }
  return { value: next, nextIndex: index + 1 };
}

function splitOption(token: string): { name: string; inline?: string } {
  const separator = token.indexOf("=");
  if (separator === -1) return { name: token };
  return { name: token.slice(0, separator), inline: token.slice(separator + 1) };
}

function parseKind(value: string): BackupKindName {
  const normalized = value.trim().toUpperCase();
  if (!BACKUP_KINDS.includes(normalized as BackupKindName)) {
    throw new Error(
      `Tipo de respaldo no válido "${value}". Valores admitidos: ${BACKUP_KINDS.join(", ")}`,
    );
  }
  return normalized as BackupKindName;
}

/** Normaliza y valida un checksum SHA-256 (admite prefijo `sha256:`). */
export function normalizeChecksum(value: string): string {
  const candidate = value.trim().toLowerCase().replace(/^sha256:/, "");
  if (!/^[a-f0-9]{64}$/.test(candidate)) {
    throw new Error(
      "El checksum debe ser un SHA-256 hexadecimal de 64 caracteres",
    );
  }
  return candidate;
}

/** Parsea los argumentos de `scripts/backup.ts`. */
export function parseBackupArgs(argv: readonly string[]): BackupArgs {
  const parsed: BackupArgs = { help: false, kind: "DATABASE", retentionDays: null };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? "";
    const { name, inline } = splitOption(token);

    switch (name) {
      case "--help":
      case "-h":
        parsed.help = true;
        break;
      case "--kind": {
        const option = readOptionValue(argv, index, inline, "--kind");
        parsed.kind = parseKind(option.value);
        index = option.nextIndex;
        break;
      }
      case "--retention": {
        const option = readOptionValue(argv, index, inline, "--retention");
        parsed.retentionDays = parseRetentionDays(option.value);
        index = option.nextIndex;
        break;
      }
      default:
        throw new Error(`Argumento no reconocido: ${token}`);
    }
  }

  return parsed;
}

/** Parsea los argumentos de `scripts/restore.ts`. */
export function parseRestoreArgs(argv: readonly string[]): RestoreArgs {
  const parsed: RestoreArgs = {
    help: false,
    yes: false,
    file: null,
    checksum: null,
    databaseUrl: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? "";
    const { name, inline } = splitOption(token);

    switch (name) {
      case "--help":
      case "-h":
        parsed.help = true;
        break;
      case "--yes":
      case "-y":
        parsed.yes = true;
        break;
      case "--file": {
        const option = readOptionValue(argv, index, inline, "--file");
        parsed.file = option.value;
        index = option.nextIndex;
        break;
      }
      case "--checksum": {
        const option = readOptionValue(argv, index, inline, "--checksum");
        parsed.checksum = normalizeChecksum(option.value);
        index = option.nextIndex;
        break;
      }
      case "--database-url": {
        const option = readOptionValue(argv, index, inline, "--database-url");
        parsed.databaseUrl = option.value;
        index = option.nextIndex;
        break;
      }
      default:
        throw new Error(`Argumento no reconocido: ${token}`);
    }
  }

  return parsed;
}
