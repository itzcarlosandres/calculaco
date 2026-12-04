import { ROLE_DEFINITIONS, type RoleKey } from "@/lib/permissions";

/**
 * Etiquetas y formateadores del panel administrativo.
 *
 * Este módulo es puro: no importa Prisma, Next ni nada que solo exista en el
 * servidor, de modo que lo pueden usar componentes de servidor y de cliente.
 */

export type BadgeTone =
  | "default"
  | "secondary"
  | "outline"
  | "success"
  | "warning"
  | "destructive"
  | "info";

type StatusDescription = { label: string; tone: BadgeTone };

const UNKNOWN: StatusDescription = { label: "Desconocido", tone: "outline" };

const CALCULATOR_STATUS: Record<string, StatusDescription> = {
  DRAFT: { label: "Borrador", tone: "warning" },
  PUBLISHED: { label: "Publicada", tone: "success" },
  ARCHIVED: { label: "Archivada", tone: "secondary" },
};

const ARTICLE_STATUS: Record<string, StatusDescription> = {
  DRAFT: { label: "Borrador", tone: "warning" },
  GENERATING: { label: "Generando con IA", tone: "info" },
  PENDING_REVIEW: { label: "En revisión", tone: "info" },
  APPROVED: { label: "Aprobado", tone: "default" },
  SCHEDULED: { label: "Programado", tone: "info" },
  PUBLISHED: { label: "Publicado", tone: "success" },
  ARCHIVED: { label: "Archivado", tone: "secondary" },
};

const PAGE_STATUS: Record<string, StatusDescription> = {
  DRAFT: { label: "Borrador", tone: "warning" },
  PUBLISHED: { label: "Publicada", tone: "success" },
  ARCHIVED: { label: "Archivada", tone: "secondary" },
};

const LEGAL_PARAMETER_STATUS: Record<string, StatusDescription> = {
  VERIFIED: { label: "Verificado", tone: "success" },
  PENDING_REVIEW: { label: "Pendiente de revisión", tone: "warning" },
  DEPRECATED: { label: "Obsoleto", tone: "secondary" },
};

const USER_STATUS: Record<string, StatusDescription> = {
  ACTIVE: { label: "Activo", tone: "success" },
  SUSPENDED: { label: "Suspendido", tone: "destructive" },
  INVITED: { label: "Invitado", tone: "info" },
};

const BACKUP_STATUS: Record<string, StatusDescription> = {
  RUNNING: { label: "En ejecución", tone: "info" },
  COMPLETED: { label: "Completado", tone: "success" },
  FAILED: { label: "Fallido", tone: "destructive" },
};

const AI_JOB_STATUS: Record<string, StatusDescription> = {
  QUEUED: { label: "En cola", tone: "info" },
  RUNNING: { label: "En ejecución", tone: "info" },
  COMPLETED: { label: "Completado", tone: "success" },
  FAILED: { label: "Fallido", tone: "destructive" },
  CANCELLED: { label: "Cancelado", tone: "secondary" },
};

function describe(
  record: Record<string, StatusDescription>,
  value: string | null | undefined,
): StatusDescription {
  if (!value) return UNKNOWN;
  return record[value] ?? { label: value, tone: "outline" };
}

export function calculatorStatusLabel(value: string | null | undefined): StatusDescription {
  return describe(CALCULATOR_STATUS, value);
}

export function articleStatusLabel(value: string | null | undefined): StatusDescription {
  return describe(ARTICLE_STATUS, value);
}

export function pageStatusLabel(value: string | null | undefined): StatusDescription {
  return describe(PAGE_STATUS, value);
}

export function legalParameterStatusLabel(
  value: string | null | undefined,
): StatusDescription {
  return describe(LEGAL_PARAMETER_STATUS, value);
}

export function userStatusLabel(value: string | null | undefined): StatusDescription {
  return describe(USER_STATUS, value);
}

export function backupStatusLabel(value: string | null | undefined): StatusDescription {
  return describe(BACKUP_STATUS, value);
}

export function aiJobStatusLabel(value: string | null | undefined): StatusDescription {
  return describe(AI_JOB_STATUS, value);
}

/** Nombre legible de un rol del sistema. */
export function roleLabel(key: string): string {
  if (key in ROLE_DEFINITIONS) return ROLE_DEFINITIONS[key as RoleKey].name;
  return key;
}

/** Tamaño legible (B, KB, MB, GB). Evita depender de BigInt en la UI. */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return unit === 0
    ? `${value} B`
    : `${value.toLocaleString("es-CO", { maximumFractionDigits: 1 })} ${units[unit]}`;
}

/** Costo en dólares con el formato de Colombia (IA). */
export function formatUsd(value: number | null | undefined, decimals = 4): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Math.min(decimals, 2),
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Convierte un `Decimal` de Prisma (o su representación string) a número. */
export function decimalToNumber(
  value: { toString(): string } | number | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  const numeric = typeof value === "number" ? value : Number(value.toString());
  return Number.isFinite(numeric) ? numeric : null;
}

/** Fecha civil (YYYY-MM-DD) de una columna DateTime de vigencia. */
export function toCivilDateString(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}

/**
 * Formatea el valor de un parámetro legal según su unidad (`ParamUnit`).
 * Los porcentajes se muestran como "4 %" y el dinero en COP.
 */
export function formatParameterValue(
  value: number | null | undefined,
  unit: string | null | undefined,
  textValue?: string | null,
): string {
  if (value === null || value === undefined) {
    return textValue && textValue.length > 0 ? textValue : "Sin valor";
  }

  switch (unit) {
    case "COP":
      return new Intl.NumberFormat("es-CO", {
        style: "currency",
        currency: "COP",
        maximumFractionDigits: 2,
      }).format(value);
    case "PERCENT":
      return `${new Intl.NumberFormat("es-CO", {
        maximumFractionDigits: 4,
      }).format(value)} %`;
    case "NUMBER":
    case "UVT":
      return new Intl.NumberFormat("es-CO", {
        maximumFractionDigits: 4,
      }).format(value);
    case "DAYS":
      return `${new Intl.NumberFormat("es-CO").format(value)} días`;
    case "HOURS":
      return `${new Intl.NumberFormat("es-CO").format(value)} horas`;
    default:
      return new Intl.NumberFormat("es-CO", {
        maximumFractionDigits: 4,
      }).format(value);
  }
}
