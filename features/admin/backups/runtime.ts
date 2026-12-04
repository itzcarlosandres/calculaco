import { existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Comprobaciones del entorno de respaldos (solo servidor).
 *
 * El botón «Crear respaldo» invoca `scripts/backup.ts` (pg_dump + gzip). Si el
 * script no está desplegado en esta instalación, el botón se deshabilita con una
 * explicación en lugar de quedar como un botón decorativo.
 */

export function backupScriptPath(): string {
  return resolve(process.cwd(), "scripts", "backup.ts");
}

export function backupScriptExists(): boolean {
  try {
    return existsSync(backupScriptPath());
  } catch {
    return false;
  }
}

/** Comando exacto que ejecuta el panel (sin interpolación de datos de usuario). */
export const BACKUP_COMMAND = "pnpm backup";

/** Un respaldo RUNNING más antiguo que esto se considera abandonado. */
export const STALE_RUNNING_BACKUP_MS = 30 * 60 * 1000;
