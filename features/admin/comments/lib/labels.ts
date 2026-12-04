/**
 * Etiquetas y tonos de los comentarios y sugerencias (`ContactMessage`).
 *
 * Los valores coinciden con los enums `ContactMessageType` y
 * `ContactMessageStatus` del esquema de Prisma.
 */

export const CONTACT_STATUS_VALUES = [
  "NEW",
  "IN_REVIEW",
  "RESOLVED",
  "SPAM",
] as const;

export type ContactStatusValue = (typeof CONTACT_STATUS_VALUES)[number];

export const CONTACT_TYPE_VALUES = [
  "CONTACT",
  "SUGGESTION",
  "ERROR_REPORT",
  "DATA_CORRECTION",
] as const;

export type ContactTypeValue = (typeof CONTACT_TYPE_VALUES)[number];

const STATUS_LABELS: Record<ContactStatusValue, { label: string; hint: string }> = {
  NEW: {
    label: "Nuevo",
    hint: "Mensaje recién recibido, sin revisar.",
  },
  IN_REVIEW: {
    label: "En revisión",
    hint: "Alguien del equipo está revisando el mensaje.",
  },
  RESOLVED: {
    label: "Resuelto",
    hint: "Se atendió la solicitud; queda el registro para auditoría.",
  },
  SPAM: {
    label: "Spam",
    hint: "Contenido no deseado; se excluye de la bandeja activa.",
  },
};

const TYPE_LABELS: Record<ContactTypeValue, string> = {
  CONTACT: "Contacto",
  SUGGESTION: "Sugerencia",
  ERROR_REPORT: "Reporte de error",
  DATA_CORRECTION: "Corrección de datos",
};

export function contactStatusLabel(value: string | null | undefined): string {
  if (!value) return "Desconocido";
  return STATUS_LABELS[value as ContactStatusValue]?.label ?? value;
}

export function contactStatusHint(value: string | null | undefined): string {
  if (!value) return "";
  return STATUS_LABELS[value as ContactStatusValue]?.hint ?? "";
}

export function contactTypeLabel(value: string | null | undefined): string {
  if (!value) return "Desconocido";
  return TYPE_LABELS[value as ContactTypeValue] ?? value;
}

/** Tono de insignia compatible con `Badge` del design system. */
export function contactStatusTone(
  value: string | null | undefined,
): "default" | "secondary" | "outline" | "success" | "warning" | "destructive" | "info" {
  switch (value) {
    case "NEW":
      return "info";
    case "IN_REVIEW":
      return "warning";
    case "RESOLVED":
      return "success";
    case "SPAM":
      return "destructive";
    default:
      return "outline";
  }
}

/** Estados a los que se puede pasar desde un estado dado (todos, salvo el mismo). */
export function nextContactStatuses(
  current: string,
): ContactStatusValue[] {
  return CONTACT_STATUS_VALUES.filter((status) => status !== current);
}
