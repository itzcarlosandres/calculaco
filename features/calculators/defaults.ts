import type { FieldSpec } from "@/calculators/types";

/**
 * Valores iniciales del formulario de una calculadora.
 *
 * Se usan en el servidor (para calcular el resultado inicial antes de hidratar)
 * y en el cliente (para el botón «Reiniciar»).
 */
export function buildDefaultValues(fields: readonly FieldSpec[]): Record<string, string> {
  const values: Record<string, string> = {};

  for (const field of fields) {
    if (field.defaultValue !== undefined) {
      values[field.name] = String(field.defaultValue);
    } else if (field.type === "date") {
      values[field.name] = "";
    } else if (field.type === "select") {
      values[field.name] = field.options?.[0]?.value ?? "";
    } else if (field.type === "boolean") {
      values[field.name] = "false";
    } else {
      values[field.name] = "";
    }
  }

  return values;
}
