"use server";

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
  validationFailure,
  type AdminActionResult,
} from "@/features/admin/lib/action-result";
import { civilDateToDate, rangesOverlap } from "@/features/admin/lib/validation";
import { assertPermission } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

import {
  legalParameterVersionSchema,
  type LegalParameterVersionValues,
} from "./schemas";

/**
 * Crea una NUEVA versión de un parámetro legal.
 *
 * Reglas de vigencia:
 * 1. No puede existir otra versión con la misma `validFrom`.
 * 2. Los rangos `[validFrom, validTo)` no pueden solaparse.
 * 3. Si la versión abierta anterior empieza antes de la nueva, se cierra
 *    automáticamente en la fecha de inicio de la nueva versión (así se
 *    reemplaza un valor vigente sin dejar huecos ni solapamientos). Cualquier
 *    otro solapamiento se rechaza.
 *
 * Todo ocurre en una transacción junto con el `AuditLog`.
 */
export async function createLegalParameterVersionAction(
  parameterKey: string,
  values: LegalParameterVersionValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("param.manage");

    if (!parameterKey) return actionFailure("El parámetro indicado no es válido.");

    const parsed = legalParameterVersionSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);
    const data = parsed.data;

    const parameter = await prisma.legalParameter.findUnique({
      where: { key: parameterKey },
      include: { versions: true },
    });

    if (!parameter) return actionFailure("El parámetro legal no existe.");

    const newFrom = civilDateToDate(data.validFrom);
    const newTo = data.validTo ? civilDateToDate(data.validTo) : null;

    const duplicated = parameter.versions.find(
      (version) => version.validFrom.getTime() === newFrom.getTime(),
    );
    if (duplicated) {
      return actionFailure("Ya existe una versión con esa fecha de inicio.", {
        validFrom: ["Elige otra fecha de inicio: ya hay una versión en esa fecha."],
      });
    }

    const overlapping = parameter.versions.filter((version) =>
      rangesOverlap(
        { from: version.validFrom, to: version.validTo },
        { from: newFrom, to: newTo },
      ),
    );

    const closable = overlapping.filter(
      (version) =>
        version.validTo === null && version.validFrom.getTime() < newFrom.getTime(),
    );

    if (overlapping.length > closable.length) {
      const conflicts = overlapping
        .filter((version) => !closable.includes(version))
        .map(
          (version) =>
            `${version.validFrom.toISOString().slice(0, 10)} → ${
              version.validTo ? version.validTo.toISOString().slice(0, 10) : "sin fin"
            }`,
        );
      return actionFailure(
        `El rango se solapa con versiones existentes: ${conflicts.join(", ")}. Ajusta las fechas.`,
        { validFrom: ["La vigencia se solapa con otra versión existente."] },
      );
    }

    const context = await currentAuditContext();
    const versionToClose = closable[0] ?? null;

    const created = await prisma.$transaction(async (tx) => {
      if (versionToClose) {
        await tx.legalParameterVersion.update({
          where: { id: versionToClose.id },
          data: { validTo: newFrom },
        });
      }

      const version = await tx.legalParameterVersion.create({
        data: {
          parameterId: parameter.id,
          value: data.value === "" ? null : data.value,
          textValue: data.textValue || null,
          status: data.status,
          validFrom: newFrom,
          validTo: newTo,
          sourceName: data.sourceName || null,
          sourceUrl: data.sourceUrl || null,
          normativeRef: data.normativeRef || null,
          verifiedAt: data.verifiedAt ? civilDateToDate(data.verifiedAt) : null,
          verifiedBy: data.status === "VERIFIED" ? user.id : null,
          changeNote: data.changeNote,
        },
      });

      await writeAuditLog(tx, {
        actor: user,
        action: ADMIN_AUDIT_ACTIONS.legalParameterVersionCreate,
        resourceType: "LegalParameterVersion",
        resourceId: version.id,
        before: versionToClose
          ? {
              parameterKey: parameter.key,
              closedVersionId: versionToClose.id,
              previousValidTo: versionToClose.validTo,
            }
          : { parameterKey: parameter.key },
        after: {
          parameterKey: parameter.key,
          value: data.value === "" ? null : data.value,
          textValue: data.textValue || null,
          status: data.status,
          validFrom: data.validFrom,
          validTo: data.validTo || null,
          sourceName: data.sourceName || null,
          sourceUrl: data.sourceUrl || null,
          normativeRef: data.normativeRef || null,
          verifiedAt: data.verifiedAt || null,
          automaticClose: versionToClose
            ? { versionId: versionToClose.id, validTo: data.validFrom }
            : null,
        },
        context,
      });

      return version;
    });

    revalidatePath("/");
    revalidatePath("/calculadoras", "layout");
    revalidatePath("/admin/parametros-legales");
    revalidatePath(`/admin/parametros-legales/${parameterKey}`);

    return actionSuccess(
      versionToClose
        ? "Versión registrada y vigencia anterior cerrada automáticamente."
        : "Versión registrada.",
      { id: created.id },
    );
  } catch (error) {
    return failureFromError(error, "createLegalParameterVersion");
  }
}
