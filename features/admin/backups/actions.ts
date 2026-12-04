"use server";

import { spawn } from "node:child_process";
import { revalidatePath } from "next/cache";

import {
  ADMIN_AUDIT_ACTIONS,
  currentAuditContext,
  writeAuditLog,
} from "@/features/admin/lib/audit";
import {
  actionFailure,
  actionSuccess,
  failureFromError,
  type AdminActionResult,
} from "@/features/admin/lib/action-result";
import { assertPermission } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

import { findActiveBackup } from "./queries";
import {
  BACKUP_COMMAND,
  backupScriptExists,
  backupScriptPath,
  STALE_RUNNING_BACKUP_MS,
} from "./runtime";

/**
 * Solicita un respaldo real de la base de datos.
 *
 * El panel no ejecuta pg_dump dentro del proceso de Next: lanza en segundo plano
 * el script `scripts/backup.ts` (que crea su propio `BackupRecord`, calcula
 * SHA-256 y aplica retención). Aquí se valida el permiso, se evita duplicar un
 * respaldo en curso y se deja constancia en la auditoría.
 */
export async function createBackupAction(): Promise<
  AdminActionResult<{ started: boolean }>
> {
  try {
    const actor = await assertPermission("backup.run");

    if (!backupScriptExists()) {
      return actionFailure(
        "El script de respaldo no está disponible en esta instalación (scripts/backup.ts). Consulta docs/BACKUPS.md antes de habilitar el botón.",
      );
    }

    const active = await findActiveBackup();
    if (active) {
      const age = Date.now() - active.startedAt.getTime();
      if (age < STALE_RUNNING_BACKUP_MS) {
        return actionFailure(
          `Ya hay un respaldo en ejecución (${active.filename}). Espera a que termine antes de lanzar otro.`,
        );
      }
    }

    try {
      const child = spawn(BACKUP_COMMAND, {
        cwd: process.cwd(),
        detached: true,
        stdio: "ignore",
        shell: true,
        windowsHide: true,
        env: process.env,
      });
      child.unref();
    } catch (error) {
      return actionFailure(
        `No fue posible iniciar el script de respaldo: ${
          error instanceof Error ? error.message : "error desconocido"
        }`,
      );
    }

    const context = await currentAuditContext();
    await prisma.$transaction(async (tx) => {
      await writeAuditLog(tx, {
        actor,
        action: ADMIN_AUDIT_ACTIONS.backupRequested,
        resourceType: "BackupRecord",
        resourceId: null,
        after: {
          requestedBy: actor.email,
          command: BACKUP_COMMAND,
          script: backupScriptPath(),
        },
        context,
      });
    });

    revalidatePath("/admin/respaldos");
    revalidatePath("/admin/auditoria");

    return actionSuccess(
      "Respaldo iniciado en segundo plano. Actualiza la página en unos segundos para ver el nuevo BackupRecord.",
      { started: true },
    );
  } catch (error) {
    return failureFromError(error, "createBackup");
  }
}
