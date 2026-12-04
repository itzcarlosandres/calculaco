"use client";

import * as React from "react";

import { AsyncActionButton } from "@/features/admin/components/async-action-button";
import { ConfirmAction } from "@/features/admin/components/confirm-action";
import {
  revokeUserSessionsAction,
  setUserStatusAction,
} from "@/features/admin/users/actions";

/**
 * Acciones sensibles sobre un usuario: suspender/reactivar y forzar el cierre de
 * sus sesiones. Ambas se ejecutan en el servidor con `user.manage`, escriben
 * auditoría y revocan filas `Session` reales.
 */
export function UserAdminActions({
  userId,
  status,
  isSelf,
  activeSessions,
}: {
  userId: string;
  status: string;
  isSelf: boolean;
  activeSessions: number;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {status === "SUSPENDED" ? (
        <ConfirmAction
          triggerLabel="Reactivar usuario"
          title="¿Reactivar esta cuenta?"
          description="El usuario podrá iniciar sesión de nuevo con su contraseña actual. Sus sesiones anteriores siguen revocadas."
          confirmLabel="Reactivar"
          variant="outline"
          successMessage="Usuario reactivado."
          action={() => setUserStatusAction(userId, "ACTIVE")}
        />
      ) : (
        <ConfirmAction
          triggerLabel="Suspender usuario"
          title="¿Suspender esta cuenta?"
          description="Se actualiza el estado a SUSPENDED y se revocan todas sus sesiones activas en la misma transacción. El usuario no podrá entrar mientras esté suspendido."
          confirmLabel="Suspender y revocar sesiones"
          variant="destructive"
          disabled={isSelf}
          disabledReason="No puedes suspender tu propia cuenta."
          successMessage="Usuario suspendido."
          action={() => setUserStatusAction(userId, "SUSPENDED")}
        />
      )}

      <AsyncActionButton
        action={() => revokeUserSessionsAction(userId)}
        label={
          activeSessions > 0
            ? `Forzar cierre de sesiones (${activeSessions})`
            : "Forzar cierre de sesiones"
        }
        pendingLabel="Revocando…"
        variant="outline"
        disabled={activeSessions === 0}
        disabledReason="El usuario no tiene sesiones activas."
        successMessage="Sesiones revocadas."
      />

      {isSelf ? (
        <span className="self-center text-caption text-muted-foreground">
          En tu propia cuenta se conserva la sesión actual.
        </span>
      ) : null}
    </div>
  );
}
