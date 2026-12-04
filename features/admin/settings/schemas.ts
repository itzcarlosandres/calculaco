import { z } from "zod";

import {
  optionalText,
  requiredText,
} from "@/features/admin/lib/validation";

/**
 * Secciones de configuración general (`SiteSetting`).
 *
 * Cada sección tiene su propio esquema Zod; la Server Action recibe la sección y
 * los valores del formulario, valida con el esquema correspondiente y guarda
 * todas sus claves en una transacción con auditoría.
 */

export const SETTINGS_SECTIONS = [
  "site",
  "contacto",
  "publicidad",
  "analiticas",
  "consentimiento",
  "ia",
  "calculadoras",
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export function isSettingsSection(value: string): value is SettingsSection {
  return (SETTINGS_SECTIONS as readonly string[]).includes(value);
}

const emailSchema = z
  .string()
  .trim()
  .min(5, "El correo de contacto es obligatorio.")
  .max(200, "El correo no puede superar los 200 caracteres.")
  .refine(
    (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "Escribe un correo electrónico válido.",
  );

export const siteSettingsSchema = z.object({
  siteName: requiredText(2, 80, "El nombre del sitio"),
  siteSlogan: requiredText(2, 140, "El eslogan"),
  siteDescription: requiredText(20, 400, "La descripción del sitio"),
});

export const contactSettingsSchema = z.object({
  contactEmail: emailSchema,
});

export const adsSettingsSchema = z
  .object({
    adsEnabled: z.boolean(),
    adsPublisherId: optionalText(64, "El publisher ID"),
    adsTxtContent: optionalText(20_000, "El contenido de ads.txt"),
  })
  .superRefine((data, ctx) => {
    if (data.adsEnabled) {
      if (!/^ca-pub-\d{10,20}$/.test(data.adsPublisherId)) {
        ctx.addIssue({
          code: "custom",
          path: ["adsPublisherId"],
          message:
            "Para activar la publicidad necesitas un publisher ID válido de AdSense (ca-pub-…).",
        });
      }
    }
  });

export const analyticsSettingsSchema = z
  .object({
    analyticsEnabled: z.boolean(),
    ga4MeasurementId: optionalText(32, "El ID de medición"),
  })
  .superRefine((data, ctx) => {
    if (data.analyticsEnabled && !/^G-[A-Z0-9]{6,20}$/.test(data.ga4MeasurementId)) {
      ctx.addIssue({
        code: "custom",
        path: ["ga4MeasurementId"],
        message:
          "Para activar GA4 necesitas un ID de medición válido (G-XXXXXXX).",
      });
    }
  });

export const consentSettingsSchema = z.object({
  consentMode: z.enum(["opt-in", "opt-out"]),
});

export const aiSettingsSchema = z.object({
  aiEnabled: z.boolean(),
  aiEditorialTone: requiredText(3, 200, "El tono editorial"),
  aiLanguage: requiredText(2, 20, "El idioma de generación"),
});

export const calculatorsSettingsSchema = z.object({
  calculatorsDisclaimer: requiredText(20, 600, "El aviso de calculadoras"),
});

export type SiteSettingsValues = z.infer<typeof siteSettingsSchema>;
export type ContactSettingsValues = z.infer<typeof contactSettingsSchema>;
export type AdsSettingsValues = z.infer<typeof adsSettingsSchema>;
export type AnalyticsSettingsValues = z.infer<typeof analyticsSettingsSchema>;
export type ConsentSettingsValues = z.infer<typeof consentSettingsSchema>;
export type AiSettingsValues = z.infer<typeof aiSettingsSchema>;
export type CalculatorsSettingsValues = z.infer<typeof calculatorsSettingsSchema>;

/** Clave `SiteSetting` de cada campo del formulario, por sección. */
export const SETTINGS_FIELD_KEYS: Record<
  SettingsSection,
  Record<string, string>
> = {
  site: {
    siteName: "site.name",
    siteSlogan: "site.slogan",
    siteDescription: "site.description",
  },
  contacto: {
    contactEmail: "site.contactEmail",
  },
  publicidad: {
    adsEnabled: "ads.enabled",
    adsPublisherId: "ads.publisherId",
    adsTxtContent: "ads.adsTxtContent",
  },
  analiticas: {
    analyticsEnabled: "analytics.enabled",
    ga4MeasurementId: "analytics.ga4MeasurementId",
  },
  consentimiento: {
    consentMode: "consent.mode",
  },
  ia: {
    aiEnabled: "ai.enabled",
    aiEditorialTone: "ai.editorialTone",
    aiLanguage: "ai.language",
  },
  calculadoras: {
    calculatorsDisclaimer: "calculators.disclaimer",
  },
};

/** Esquema por sección (validación de servidor). */
export const SETTINGS_SCHEMAS = {
  site: siteSettingsSchema,
  contacto: contactSettingsSchema,
  publicidad: adsSettingsSchema,
  analiticas: analyticsSettingsSchema,
  consentimiento: consentSettingsSchema,
  ia: aiSettingsSchema,
  calculadoras: calculatorsSettingsSchema,
} as const;

/** Todas las claves administradas por esta pantalla. */
export const MANAGED_SETTING_KEYS: string[] = Object.values(
  SETTINGS_FIELD_KEYS,
).flatMap((keys) => Object.values(keys));
