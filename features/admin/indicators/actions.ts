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
import { civilDateToDate } from "@/features/admin/lib/validation";
import { assertPermission } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

import { indicatorValueSchema, type IndicatorValueValues } from "./schemas";

/**
 * Registra un valor de indicador económico con su período, fuente y fecha de
 * verificación. El valor se registra en transacción con el `AuditLog`.
 */
export async function createIndicatorValueAction(
  indicatorKey: string,
  values: IndicatorValueValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("indicator.manage");

    if (!indicatorKey) return actionFailure("El indicador indicado no es válido.");

    const parsed = indicatorValueSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);
    const data = parsed.data;

    const indicator = await prisma.economicIndicator.findUnique({
      where: { key: indicatorKey },
      select: { id: true, key: true, name: true, sourceName: true, sourceUrl: true },
    });

    if (!indicator) return actionFailure("El indicador económico no existe.");

    const validFrom = civilDateToDate(data.validFrom);

    const duplicated = await prisma.economicIndicatorValue.findFirst({
      where: { indicatorId: indicator.id, validFrom },
      select: { id: true },
    });

    if (duplicated) {
      return actionFailure("Ya existe un valor registrado para esa fecha.", {
        validFrom: ["Elige otra fecha: ya hay un valor para este indicador en ese día."],
      });
    }

    const context = await currentAuditContext();

    const created = await prisma.$transaction(async (tx) => {
      const value = await tx.economicIndicatorValue.create({
        data: {
          indicatorId: indicator.id,
          value: data.value,
          periodLabel: data.periodLabel,
          validFrom,
          sourceUrl: data.sourceUrl || indicator.sourceUrl,
          verifiedAt: data.verifiedAt ? civilDateToDate(data.verifiedAt) : null,
        },
      });

      await writeAuditLog(tx, {
        actor: user,
        action: ADMIN_AUDIT_ACTIONS.indicatorValueCreate,
        resourceType: "EconomicIndicatorValue",
        resourceId: value.id,
        after: {
          indicatorKey: indicator.key,
          indicatorName: indicator.name,
          value: data.value,
          periodLabel: data.periodLabel,
          validFrom: data.validFrom,
          sourceName: indicator.sourceName,
          sourceUrl: data.sourceUrl || indicator.sourceUrl,
          verifiedAt: data.verifiedAt || null,
        },
        context,
      });

      return value;
    });

    revalidatePath("/");
    revalidatePath("/admin/indicadores");
    revalidatePath(`/admin/indicadores/${indicatorKey}`);

    return actionSuccess("Valor del indicador registrado.", { id: created.id });
  } catch (error) {
    return failureFromError(error, "createIndicatorValue");
  }
}
