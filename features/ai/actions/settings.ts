"use server";

import { revalidatePath } from "next/cache";

import { savePricing } from "@/lib/ai/budget";
import {
  clearProviderApiKey,
  saveProviderSettings,
  testConnection,
} from "@/lib/ai/settings";
import { logger } from "@/lib/logger";

import {
  AI_AUDIT_ACTIONS,
  auditAiEvent,
} from "@/features/ai/audit";
import { authorizeAi } from "@/features/ai/guard";
import {
  fieldErrorsFrom,
  formDataToObject,
  providerSettingsFormSchema,
} from "@/features/ai/schemas";
import type { AiActionState } from "@/features/ai/types";

/**
 * Server Actions de configuración del proveedor de IA.
 *
 * La API key se recibe en el formulario, se cifra en el servidor y nunca se
 * devuelve al cliente. La acción de prueba de conexión solo devuelve el
 * resultado operativo (sin clave).
 */

export async function saveProviderAction(
  _previousState: AiActionState,
  formData: FormData,
): Promise<AiActionState> {
  const auth = await authorizeAi("ai.manage");
  if (!auth.ok) return { status: "error", message: auth.message };

  const parsed = providerSettingsFormSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa los datos del formulario.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const {
      pricingInputPer1MUsd,
      pricingOutputPer1MUsd,
      apiKey,
      ...settings
    } = parsed.data;

    await saveProviderSettings({ ...settings, apiKey });

    if (pricingInputPer1MUsd !== null && pricingOutputPer1MUsd !== null) {
      await savePricing({
        inputPer1MUsd: pricingInputPer1MUsd,
        outputPer1MUsd: pricingOutputPer1MUsd,
      });
    } else {
      await savePricing(null);
    }

    await auditAiEvent({
      actor: auth.user,
      action: AI_AUDIT_ACTIONS.providerUpdated,
      resourceType: "AIProvider",
      resourceId: "deepseek",
      metadata: {
        baseUrl: settings.baseUrl,
        model: settings.model,
        isEnabled: settings.isEnabled,
        keyUpdated: Boolean(apiKey),
        dailyBudgetUsd: settings.dailyBudgetUsd,
        monthlyBudgetUsd: settings.monthlyBudgetUsd,
        pricingConfigured: pricingInputPer1MUsd !== null,
      },
    });

    revalidatePath("/admin/ia");
    revalidatePath("/admin/ia/configuracion");
    revalidatePath("/admin/ia/cola");

    return {
      status: "success",
      message: settings.isEnabled
        ? "Configuración guardada. La IA queda habilitada; el worker tomará los trabajos en cola."
        : "Configuración guardada. La generación queda deshabilitada hasta que actives el interruptor.",
    };
  } catch (error) {
    logger.error("No se pudo guardar la configuración de IA", {
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message:
        "No se pudo guardar la configuración. Verifica la URL base y vuelve a intentarlo.",
    };
  }
}

/** Llama al proveedor con una petición mínima real. Sin clave no hay red. */
export async function testConnectionAction(): Promise<AiActionState> {
  const auth = await authorizeAi("ai.manage");
  if (!auth.ok) return { status: "error", message: auth.message };

  try {
    const result = await testConnection();

    await auditAiEvent({
      actor: auth.user,
      action: AI_AUDIT_ACTIONS.connectionTested,
      resourceType: "AIProvider",
      resourceId: "deepseek",
      metadata: {
        ok: result.ok,
        code: result.ok ? null : result.code,
        latencyMs: result.ok ? result.latencyMs : null,
      },
    });

    revalidatePath("/admin/ia/configuracion");

    if (result.ok) {
      return {
        status: "success",
        message: result.message,
        connection: {
          ok: true,
          latencyMs: result.latencyMs,
          model: result.model,
          sample: result.sample,
        },
      };
    }

    return {
      status: "error",
      message: result.message,
      connection: { ok: false, code: result.code },
    };
  } catch (error) {
    logger.error("No se pudo probar la conexión de IA", {
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "Ocurrió un error inesperado al probar la conexión.",
    };
  }
}

/** Elimina la API key cifrada y deshabilita el proveedor. */
export async function clearApiKeyAction(): Promise<AiActionState> {
  const auth = await authorizeAi("ai.manage");
  if (!auth.ok) return { status: "error", message: auth.message };

  try {
    const row = await clearProviderApiKey();
    if (!row) {
      return {
        status: "error",
        message: "El proveedor de IA no está inicializado.",
      };
    }

    await auditAiEvent({
      actor: auth.user,
      action: AI_AUDIT_ACTIONS.providerKeyCleared,
      resourceType: "AIProvider",
      resourceId: row.key,
    });

    revalidatePath("/admin/ia");
    revalidatePath("/admin/ia/configuracion");

    return {
      status: "success",
      message:
        "API key eliminada. La generación con IA queda deshabilitada hasta configurar una clave nueva.",
    };
  } catch (error) {
    logger.error("No se pudo eliminar la API key de IA", {
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "No se pudo eliminar la API key. Inténtalo de nuevo.",
    };
  }
}
