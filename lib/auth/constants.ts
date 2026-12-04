/**
 * Constantes compartidas del módulo de autenticación.
 *
 * Este archivo es intencionalmente puro (sin `next/headers`, sin Prisma, sin
 * variables de entorno obligatorias): lo importan tanto el servidor como
 * `proxy.ts`, que corre antes de que exista contexto de render.
 */

/**
 * Nombres posibles de la cookie de sesión de Auth.js v5.
 *
 * - `authjs.session-token`: HTTP y HTTPS en desarrollo.
 * - `__Secure-authjs.session-token`: HTTPS en producción (prefijo `__Secure-`).
 *
 * `proxy.ts` solo comprueba la existencia de la cookie (verificación optimista);
 * la validación fuerte contra la tabla `Session` vive en `lib/auth/session.ts`.
 */
export const SESSION_COOKIE_NAMES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
] as const;

/**
 * Cookie httpOnly que transporta el reto de segundo factor entre el paso de
 * contraseña y el paso de código TOTP. Su contenido va cifrado con
 * `encryptSecret` (AES-256-GCM) y caduca en {@link TWO_FACTOR_CHALLENGE_TTL_MS}.
 */
export const TWO_FACTOR_CHALLENGE_COOKIE = "calculaco.2fa-challenge";

/** Vigencia del reto de segundo factor: 10 minutos. */
export const TWO_FACTOR_CHALLENGE_TTL_MS = 10 * 60 * 1000;

/** Emisor que se publica en la URL `otpauth://` y en la app autenticadora. */
export const TWO_FACTOR_ISSUER = "CalculaCO";

/** Parámetros TOTP (RFC 6238). */
export const TOTP_DIGITS = 6;
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_WINDOW = 1;
export const TOTP_SECRET_BYTES = 20;

/** Códigos de recuperación: 10 códigos de 10 caracteres base32 (sin ambigüedad). */
export const RECOVERY_CODE_COUNT = 10;
export const RECOVERY_CODE_LENGTH = 10;

/** Bloqueo de cuenta tras intentos fallidos de inicio de sesión. */
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MINUTES = 15;

/** Vigencia del enlace de restablecimiento de contraseña: 1 hora. */
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

/** Ruta del panel administrativo (protegida de forma optimista en `proxy.ts`). */
export const ADMIN_ROOT = "/admin";

/** Página de inicio de sesión. */
export const LOGIN_PATH = "/login";

/** Página a la que se redirige cuando falta un permiso. */
export const FORBIDDEN_PATH = "/admin/sin-permiso";

/** Rutas públicas del panel que no exigen sesión. */
export const PUBLIC_AUTH_PATHS = [
  "/login",
  "/login/2fa",
  "/recuperar-contrasena",
  "/restablecer-contrasena",
] as const;

/** Longitud mínima y máxima admitida de contraseña. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
