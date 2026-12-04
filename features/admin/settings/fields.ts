import type { SettingsSection } from "./schemas";

/**
 * Metadatos de los campos de configuración.
 *
 * Datos puros (sin Zod en el cliente) para que la pantalla renderice los
 * formularios de forma declarativa y el servidor valide con su esquema.
 */

export type SettingsFieldKind = "text" | "textarea" | "switch" | "select" | "email" | "url";

export type SettingsField = {
  /** Nombre del campo en el formulario y en el esquema Zod. */
  name: string;
  label: string;
  kind: SettingsFieldKind;
  description?: string;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
  rows?: number;
};

export type SettingsSectionMeta = {
  key: SettingsSection;
  title: string;
  description: string;
  fields: SettingsField[];
  warning?: string;
  /** Aviso adicional bajo el formulario (texto informativo). */
  note?: string;
};

export const SETTINGS_SECTION_META: SettingsSectionMeta[] = [
  {
    key: "site",
    title: "Sitio",
    description:
      "Identidad pública de CalculaCO: nombre, eslogan y descripción usados en metadatos y pie de página.",
    fields: [
      { name: "siteName", label: "Nombre del sitio", kind: "text", placeholder: "CalculaCO" },
      {
        name: "siteSlogan",
        label: "Eslogan",
        kind: "text",
        placeholder: "Calcula fácil. Decide mejor.",
      },
      {
        name: "siteDescription",
        label: "Descripción",
        kind: "textarea",
        rows: 4,
        description: "Se usa en la meta descripción general y en el pie de página.",
      },
    ],
  },
  {
    key: "contacto",
    title: "Contacto",
    description:
      "Correo público para sugerencias, correcciones y consultas. Debe ser un buzón real atendido.",
    fields: [
      {
        name: "contactEmail",
        label: "Correo de contacto",
        kind: "email",
        placeholder: "contacto@calculaco.co",
        description:
          "No se muestran ni se almacenan secretos aquí. Confirma el buzón antes de publicar el sitio.",
      },
    ],
  },
  {
    key: "publicidad",
    title: "Publicidad",
    description:
      "AdSense permanece desactivado por defecto. Activarlo requiere publisher ID real, ads.txt y consentimiento.",
    warning:
      "AdSense y cualquier CMP (plataforma de gestión del consentimiento) requieren autorización expresa de la organización y revisión legal antes de activarse. Sin publisher ID y sin CMP certificada por Google, la publicidad debe quedar desactivada.",
    fields: [
      {
        name: "adsEnabled",
        label: "Publicidad activada",
        kind: "switch",
        description:
          "Desactivado por defecto. Al activarlo, el sitio público cargará los espacios publicitarios configurados.",
      },
      {
        name: "adsPublisherId",
        label: "Publisher ID de AdSense",
        kind: "text",
        placeholder: "ca-pub-0000000000000000",
        description: "Identificador público de la cuenta (no es una credencial).",
      },
      {
        name: "adsTxtContent",
        label: "Contenido de /ads.txt",
        kind: "textarea",
        rows: 6,
        description:
          "Solo se publica cuando la publicidad está activa. Debe contener las líneas oficiales de AdSense.",
      },
    ],
  },
  {
    key: "analiticas",
    title: "Analíticas",
    description:
      "Analítica externa (GA4) desactivada por defecto. La analítica interna de CalculaCO no depende de esta sección.",
    fields: [
      {
        name: "analyticsEnabled",
        label: "Google Analytics 4 activado",
        kind: "switch",
        description: "Requiere un ID de medición real y consentimiento de cookies.",
      },
      {
        name: "ga4MeasurementId",
        label: "ID de medición GA4",
        kind: "text",
        placeholder: "G-XXXXXXXXXX",
      },
    ],
  },
  {
    key: "consentimiento",
    title: "Consentimiento",
    description:
      "Modo de consentimiento para cookies publicitarias y de medición. Debe coincidir con la CMP certificada que se use.",
    warning:
      "Para tráfico del EEE y Reino Unido se exige una CMP certificada por Google. No actives publicidad ni GA4 sin ese consentimiento verificado.",
    fields: [
      {
        name: "consentMode",
        label: "Modo de consentimiento",
        kind: "select",
        options: [
          { value: "opt-in", label: "Opt-in (consentimiento previo)" },
          { value: "opt-out", label: "Opt-out (exclusión posterior)" },
        ],
      },
    ],
  },
  {
    key: "ia",
    title: "Inteligencia artificial",
    description:
      "Interruptor global de generación con IA y ajustes editoriales por defecto. Sin API key configurada, la generación no se ejecuta.",
    fields: [
      {
        name: "aiEnabled",
        label: "Generación con IA activada",
        kind: "switch",
        description:
          "Requiere API key cifrada y presupuesto aprobado. La IA solo redacta borradores; nunca publica ni calcula.",
      },
      {
        name: "aiEditorialTone",
        label: "Tono editorial por defecto",
        kind: "text",
        placeholder: "informativo, claro y verificable",
      },
      {
        name: "aiLanguage",
        label: "Idioma de generación",
        kind: "text",
        placeholder: "es-CO",
      },
    ],
  },
  {
    key: "calculadoras",
    title: "Aviso de calculadoras",
    description:
      "Texto de responsabilidad que se muestra en todas las calculadoras y en los resultados.",
    fields: [
      {
        name: "calculatorsDisclaimer",
        label: "Aviso legal",
        kind: "textarea",
        rows: 4,
        description:
          "Debe dejar claro que los resultados son orientativos y no sustituyen asesoría profesional.",
      },
    ],
  },
];

export function getSettingsSectionMeta(
  section: SettingsSection,
): SettingsSectionMeta {
  const meta = SETTINGS_SECTION_META.find((item) => item.key === section);
  if (!meta) throw new Error(`Sección de configuración desconocida: ${section}`);
  return meta;
}
