"use server";

import { revalidatePath } from "next/cache";

import {
  ADMIN_AUDIT_ACTIONS,
  currentAuditContext,
  writeAuditLog,
} from "@/features/admin/lib/audit";
import {
  failureFromError,
  validationFailure,
} from "@/features/admin/lib/action-result";
import { getSettingsSectionMeta } from "@/features/admin/settings/fields";
import {
  isSettingsSection,
  SETTINGS_FIELD_KEYS,
  SETTINGS_SCHEMAS,
  type SettingsSection,
} from "@/features/admin/settings/schemas";
import { assertPermission } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

/** Estado serializable de los formularios de configuración. */
export type SettingsFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string[]>;
  savedSection?: SettingsSection;
  savedAt?: string;
};

export const initialSettingsFormState: SettingsFormState = { status: "idle" };

function readSectionValues(
  section: SettingsSection,
  formData: FormData,
): Record<string, string | boolean> {
  const meta = getSettingsSectionMeta(section);
  const values: Record<string, string | boolean> = {};

  for (const field of meta.fields) {
    if (field.kind === "switch") {
      values[field.name] = formData.get(field.name) === "true";
    } else {
      values[field.name] = String(formData.get(field.name) ?? "").trim();
    }
  }

  return values;
}

/**
 * Guarda una sección de configuración general.
 *
 * Valida con el esquema Zod de la sección, escribe en `SiteSetting` y registra
 * la auditoría (antes/después) en la MISMA transacción. La publicidad sigue
 * desactivada por defecto: activarla exige publisher ID real.
 */
export async function saveSettingsSectionAction(
  _previous: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  try {
    const actor = await assertPermission("settings.manage");

    const sectionRaw = String(formData.get("section") ?? "");
    if (!isSettingsSection(sectionRaw)) {
      return { status: "error", message: "Sección de configuración no válida." };
    }
    const section = sectionRaw;

    const rawValues = readSectionValues(section, formData);
    const parsed = SETTINGS_SCHEMAS[section].safeParse(rawValues);

    if (!parsed.success) {
      const failure = validationFailure(parsed.error);
      return {
        status: "error",
        message: failure.message,
        fieldErrors: failure.fieldErrors,
      };
    }

    const fieldKeys = SETTINGS_FIELD_KEYS[section];
    const parsedValues = parsed.data as Record<string, unknown>;
    const entries = Object.entries(fieldKeys).map(([field, settingKey]) => ({
      settingKey,
      field,
      value: parsedValues[field],
    }));

    const context = await currentAuditContext();
    const settingKeys = entries.map((entry) => entry.settingKey);

    await prisma.$transaction(async (tx) => {
      const beforeRows = await tx.siteSetting.findMany({
        where: { key: { in: settingKeys } },
        select: { key: true, value: true },
      });
      const before = Object.fromEntries(
        beforeRows.map((row) => [row.key, row.value]),
      );

      for (const entry of entries) {
        await tx.siteSetting.upsert({
          where: { key: entry.settingKey },
          create: {
            key: entry.settingKey,
            value: entry.value as never,
            updatedById: actor.id,
          },
          update: {
            value: entry.value as never,
            updatedById: actor.id,
          },
        });
      }

      await writeAuditLog(tx, {
        actor,
        action: ADMIN_AUDIT_ACTIONS.settingsUpdate,
        resourceType: "SiteSetting",
        resourceId: section,
        before,
        after: Object.fromEntries(
          entries.map((entry) => [entry.settingKey, entry.value]),
        ),
        metadata: { section },
        context,
      });
    });

    // El nombre/eslogan/descripción afectan a todo el sitio; el resto solo a
    // páginas públicas concretas.
    if (section === "site" || section === "contacto" || section === "calculadoras") {
      revalidatePath("/", "layout");
    } else {
      revalidatePath("/");
    }
    revalidatePath("/admin/configuracion");

    return {
      status: "success",
      message: "Configuración guardada y auditada.",
      savedSection: section,
      savedAt: new Date().toISOString(),
    };
  } catch (error) {
    const failure = failureFromError(error, "saveSettingsSection");
    return {
      status: "error",
      message: failure.message,
      fieldErrors: failure.fieldErrors,
    };
  }
}
