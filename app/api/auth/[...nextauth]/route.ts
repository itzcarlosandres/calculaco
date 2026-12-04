import { handlers } from "@/auth";

/**
 * Endpoint de Auth.js: `/api/auth/*` (sesión, callback de credenciales, CSRF,
 * cierre de sesión). El runtime debe ser Node.js porque la verificación de
 * contraseñas usa bcrypt.
 */
export const { GET, POST } = handlers;

export const runtime = "nodejs";
