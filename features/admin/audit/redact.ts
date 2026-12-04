/**
 * Redacción de secretos en el detalle de auditoría.
 *
 * El `AuditLog` se escribe sin contraseñas ni tokens, pero como defensa en
 * profundidad el visor enmascara cualquier clave sensible antes de mostrar el
 * JSON (por ejemplo si una versión futura guardara un campo nuevo).
 */

const SENSITIVE_KEY =
  /(pass(word|wd)?|secret|token|api[-_]?key|authorization|cookie|session[-_]?token|recovery[-_]?code|passwordhash)/i;

const REDACTED = "[redactado]";
const MAX_DEPTH = 6;

function redact(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return "[profundidad máxima]";
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((item) => redact(item, depth + 1));
  }
  if (typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_KEY.test(key) ? REDACTED : redact(item, depth + 1);
    }
    return result;
  }
  if (typeof value === "string" && value.length > 4000) {
    return `${value.slice(0, 4000)}…[truncado]`;
  }
  return value;
}

/** Devuelve una copia segura para mostrar; nunca lanza. */
export function redactAuditJson(value: unknown): unknown {
  try {
    return redact(value);
  } catch {
    return "[no fue posible mostrar el detalle]";
  }
}

/** Serializa para `<pre>` con indentación (el escape lo hace React). */
export function formatAuditJson(value: unknown): string {
  const redacted = redactAuditJson(value);
  if (redacted === null || redacted === undefined) return "—";
  try {
    return JSON.stringify(redacted, null, 2);
  } catch {
    return "[no fue posible serializar el detalle]";
  }
}
