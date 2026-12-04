import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  assertBackupRootSafe,
  buildBackupFilename,
  DEFAULT_BACKUP_RETENTION_DAYS,
  describeConnection,
  formatBytes,
  isInsideDirectory,
  normalizeChecksum,
  parseBackupArgs,
  parsePostgresUrl,
  parseRestoreArgs,
  parseRetentionDays,
  redactConnectionString,
  redactSecrets,
  resolveBackupFileInsideRoot,
  sanitizeFilenamePart,
  selectExpiredBackups,
  sha256Hex,
  utcFileTimestamp,
} from "@/scripts/backup-core";

/**
 * Pruebas de las funciones puras de los scripts de respaldo/restauración.
 * No tocan base de datos, red ni disco: solo lógica de checksum, retención,
 * rutas y argumentos.
 */

describe("sha256Hex", () => {
  it("calcula los vectores conocidos de SHA-256", () => {
    // Vectores de referencia de SHA-256 (FIPS 180-4).
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("acepta Buffer y Uint8Array con el mismo resultado", () => {
    expect(sha256Hex(Buffer.from("abc"))).toBe(sha256Hex("abc"));
    expect(sha256Hex(new Uint8Array([97, 98, 99]))).toBe(sha256Hex("abc"));
  });
});

describe("parsePostgresUrl", () => {
  it("interpreta la URL de desarrollo del proyecto", () => {
    const connection = parsePostgresUrl(
      "postgresql://postgres:postgres@127.0.0.1:5432/calculaco_dev?schema=public",
    );

    expect(connection).toMatchObject({
      host: "127.0.0.1",
      port: 5432,
      user: "postgres",
      password: "postgres",
      database: "calculaco_dev",
    });
  });

  it("decodifica credenciales codificadas y lee sslmode", () => {
    const connection = parsePostgresUrl(
      "postgresql://usuario:p%40ss%3Aword@db.interno:6543/calculaco?sslmode=require",
    );

    expect(connection.password).toBe("p@ss:word");
    expect(connection.sslMode).toBe("require");
    expect(connection.port).toBe(6543);
  });

  it("usa el puerto 5432 cuando no se especifica", () => {
    expect(parsePostgresUrl("postgresql://u:p@localhost/calculaco").port).toBe(5432);
  });

  it("rechaza URLs inválidas, sin base o sin usuario", () => {
    expect(() => parsePostgresUrl("")).toThrow(/vacía/);
    expect(() => parsePostgresUrl("mysql://u:p@host/db")).toThrow(/postgresql/);
    expect(() => parsePostgresUrl("postgresql://u:p@host:5432/")).toThrow(
      /base de datos/,
    );
    expect(() => parsePostgresUrl("postgresql://host:5432/calculaco")).toThrow(
      /usuario/,
    );
  });
});

describe("redacción de datos sensibles", () => {
  it("enmascara la contraseña de la cadena de conexión", () => {
    const redacted = redactConnectionString(
      "postgresql://postgres:postgres@127.0.0.1:5432/calculaco_dev?schema=public",
    );

    expect(redacted).toBe("postgresql://postgres:***@127.0.0.1:5432/calculaco_dev");
    expect(redacted).not.toContain("postgres:postgres");
  });

  it("describe el destino sin credenciales", () => {
    const connection = parsePostgresUrl(
      "postgresql://postgres:postgres@127.0.0.1:5432/calculaco_dev",
    );

    expect(describeConnection(connection)).toBe(
      "postgres@127.0.0.1:5432/calculaco_dev",
    );
  });

  it("redacta secretos conocidos dentro de un mensaje", () => {
    const message = "falló la conexión con postgresql://u:clave-secreta@db/x";

    expect(redactSecrets(message, ["clave-secreta"])).not.toContain(
      "clave-secreta",
    );
    expect(redactSecrets(message, ["clave-secreta"])).toContain("[redactado]");
    // Secretos demasiado cortos no se redactan (evitar falsos positivos).
    expect(redactSecrets("abc", ["ab"])).toBe("abc");
  });
});

describe("nombres de archivo", () => {
  const fixedDate = new Date("2026-12-03T22:52:10.000Z");

  it("genera una marca de tiempo UTC", () => {
    expect(utcFileTimestamp(fixedDate)).toBe("20261203-225210");
  });

  it("normaliza la base de datos y añade nonce opcional", () => {
    expect(buildBackupFilename("calculaco_dev", fixedDate)).toBe(
      "calculaco_dev-20261203-225210.dump.gz",
    );
    expect(buildBackupFilename("calculaco_dev", fixedDate, "1a2b3c")).toBe(
      "calculaco_dev-20261203-225210-1a2b3c.dump.gz",
    );
    expect(buildBackupFilename("CalculaCO Dev/Prod", fixedDate)).toBe(
      "calculaco_dev_prod-20261203-225210.dump.gz",
    );
  });

  it("nunca deja partes de ruta en el nombre del archivo", () => {
    expect(sanitizeFilenamePart("../../etc/passwd")).not.toContain("..");
    expect(sanitizeFilenamePart("../../etc/passwd")).not.toContain("/");
    expect(sanitizeFilenamePart("   ")).toBe("database");
  });
});

describe("retención de respaldos", () => {
  it("usa 14 días por defecto", () => {
    expect(parseRetentionDays(undefined)).toBe(DEFAULT_BACKUP_RETENTION_DAYS);
    expect(parseRetentionDays("")).toBe(DEFAULT_BACKUP_RETENTION_DAYS);
    expect(parseRetentionDays(undefined, 30)).toBe(30);
  });

  it("acepta enteros positivos dentro del límite", () => {
    expect(parseRetentionDays("1")).toBe(1);
    expect(parseRetentionDays(" 30 ")).toBe(30);
    expect(parseRetentionDays("3650")).toBe(3650);
  });

  it("rechaza cero, negativos, decimales y texto", () => {
    expect(() => parseRetentionDays("0")).toThrow(/entre 1 y/);
    expect(() => parseRetentionDays("-5")).toThrow(/entero/);
    expect(() => parseRetentionDays("1.5")).toThrow(/entero/);
    expect(() => parseRetentionDays("quince")).toThrow(/entero/);
    expect(() => parseRetentionDays("3651")).toThrow(/entre 1 y/);
  });

  it("selecciona solo los respaldos más antiguos que el umbral", () => {
    const now = new Date("2026-12-03T00:00:00.000Z");
    const backup = (createdAt: string) => ({
      filename: `${createdAt}.dump.gz`,
      createdAt: new Date(createdAt),
    });

    const expired = selectExpiredBackups(
      [
        backup("2026-11-01T00:00:00.000Z"), // 32 días: expira
        backup("2026-11-20T00:00:00.000Z"), // 13 días: se conserva
        backup("2026-12-03T00:00:00.000Z"), // recién creado
      ],
      { now, retentionDays: 14 },
    );

    expect(expired.map((item) => item.filename)).toEqual([
      "2026-11-01T00:00:00.000Z.dump.gz",
    ]);
  });

  it("rechaza retenciones no válidas al seleccionar", () => {
    expect(() =>
      selectExpiredBackups([], { now: new Date(), retentionDays: 0 }),
    ).toThrow(/entero positivo/);
  });
});

describe("rutas de respaldo", () => {
  const projectRoot = resolve(process.cwd(), "proyecto-de-prueba");
  const externalRoot = resolve(projectRoot, "..", "respaldos-externos");

  it("detecta si una ruta está dentro de otra", () => {
    const storage = resolve(projectRoot, "storage", "backups");

    expect(isInsideDirectory(storage, resolve(storage, "archivo.dump.gz"))).toBe(
      true,
    );
    expect(isInsideDirectory(storage, storage)).toBe(true);
    expect(
      isInsideDirectory(storage, resolve(projectRoot, "storage", "backups-evil")),
    ).toBe(false);
    expect(isInsideDirectory(storage, projectRoot)).toBe(false);
  });

  it("acepta BACKUP_ROOT fuera de public/ (incluida una ruta absoluta)", () => {
    expect(assertBackupRootSafe("./storage/backups", projectRoot)).toBe(
      resolve(projectRoot, "storage", "backups"),
    );
    expect(assertBackupRootSafe(externalRoot, projectRoot)).toBe(externalRoot);
  });

  it("rechaza BACKUP_ROOT dentro de public/", () => {
    expect(() =>
      assertBackupRootSafe("./public/respaldos", projectRoot),
    ).toThrow(/public/);
    expect(() => assertBackupRootSafe("./public", projectRoot)).toThrow(/public/);
  });

  it("resuelve --file solo dentro de BACKUP_ROOT", () => {
    const backupRoot = resolve(projectRoot, "storage", "backups");
    const file = resolve(projectRoot, "storage", "backups", "respaldo.dump.gz");

    expect(resolveBackupFileInsideRoot("respaldo.dump.gz", backupRoot)).toBe(file);
    expect(resolveBackupFileInsideRoot(file, backupRoot)).toBe(file);
    expect(() =>
      resolveBackupFileInsideRoot("../fuera.dump.gz", backupRoot),
    ).toThrow(/dentro de BACKUP_ROOT/);
    expect(() =>
      resolveBackupFileInsideRoot(resolve(projectRoot, "otro.dump.gz"), backupRoot),
    ).toThrow(/dentro de BACKUP_ROOT/);
    expect(() => resolveBackupFileInsideRoot("   ", backupRoot)).toThrow(
      /Falta la ruta/,
    );
  });
});

describe("formatBytes", () => {
  it("formatea tamaños en unidades binarias", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1.0 GB");
  });

  it("rechaza tamaños negativos", () => {
    expect(() => formatBytes(-1)).toThrow(/inválido/);
    expect(() => formatBytes(Number.NaN)).toThrow(/inválido/);
  });
});

describe("argumentos de los scripts", () => {
  it("parsea `backup` con valores por defecto", () => {
    expect(parseBackupArgs([])).toEqual({
      help: false,
      kind: "DATABASE",
      retentionDays: null,
    });
  });

  it("parsea `backup --retention 7 --kind=database`", () => {
    expect(parseBackupArgs(["--retention", "7", "--kind=database"])).toEqual({
      help: false,
      kind: "DATABASE",
      retentionDays: 7,
    });
    expect(parseBackupArgs(["--kind", "media"]).kind).toBe("MEDIA");
    expect(parseBackupArgs(["--help"]).help).toBe(true);
  });

  it("rechaza opciones desconocidas o sin valor", () => {
    expect(() => parseBackupArgs(["--desconocido"])).toThrow(/no reconocido/);
    expect(() => parseBackupArgs(["--retention"])).toThrow(/Falta el valor/);
    expect(() => parseBackupArgs(["--kind", "ZIP"])).toThrow(/no válido/);
  });

  it("parsea `restore` y normaliza el checksum", () => {
    const checksum = "A".repeat(64);

    expect(
      parseRestoreArgs([
        "--file",
        "respaldo.dump.gz",
        "--yes",
        `--checksum=sha256:${checksum}`,
      ]),
    ).toEqual({
      help: false,
      yes: true,
      file: "respaldo.dump.gz",
      checksum: "a".repeat(64),
      databaseUrl: null,
    });
  });

  it("parsea `restore --database-url` y exige --yes en el script", () => {
    const parsed = parseRestoreArgs([
      "--file",
      "respaldo.dump.gz",
      "--database-url",
      "postgresql://u:p@localhost:5432/calculaco_restore_test",
    ]);

    expect(parsed.yes).toBe(false);
    expect(parsed.databaseUrl).toContain("calculaco_restore_test");
  });

  it("rechaza checksums inválidos y opciones desconocidas", () => {
    expect(() => normalizeChecksum("no-es-un-hash")).toThrow(/SHA-256/);
    expect(() => normalizeChecksum("a".repeat(63))).toThrow(/SHA-256/);
    expect(() => parseRestoreArgs(["--checksum", "xyz"])).toThrow(/SHA-256/);
    expect(() => parseRestoreArgs(["--force"])).toThrow(/no reconocido/);
    expect(() => parseRestoreArgs(["--file"])).toThrow(/Falta el valor/);
  });
});
