import { ADMIN_ROOT, LOGIN_PATH } from "@/lib/auth/constants";

/**
 * Utilidades puras de redirección segura.
 *
 * El parámetro `next` llega por URL y es controlado por el usuario: sin
 * validación permitiría un open redirect. Solo se aceptan rutas internas
 * absolutas (`/algo`), nunca URLs absolutas ni `//dominio`.
 */

const UNSAFE_PREFIXES = [
  "/login",
  "/recuperar-contrasena",
  "/restablecer-contrasena",
  "/api/auth",
] as const;

/**
 * Devuelve una ruta interna segura a la que volver después de iniciar sesión.
 * Si el valor no es utilizable, devuelve `fallback`.
 */
export function safeNextPath(value: unknown, fallback: string = ADMIN_ROOT): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();

  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//")) return fallback;
  if (trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(trimmed)) return fallback;

  // Evita bucles hacia las propias pantallas de autenticación.
  const lower = trimmed.toLowerCase();
  if (UNSAFE_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(`${prefix}/`))) {
    return fallback;
  }

  return trimmed;
}

/** URL de inicio de sesión con el destino preservado en `next`. */
export function loginUrlFor(pathnameAndSearch: string): string {
  const next = safeNextPath(pathnameAndSearch);
  return `${LOGIN_PATH}?next=${encodeURIComponent(next)}`;
}
