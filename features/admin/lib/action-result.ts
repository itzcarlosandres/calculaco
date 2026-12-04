import { ZodError } from "zod";

import { AuthorizationError } from "@/lib/auth/errors";
import { logger } from "@/lib/logger";

/**
 * Contrato de resultado de las Server Actions del panel.
 *
 * Las acciones nunca lanzan hacia el cliente (salvo `redirect`): devuelven un
 * resultado serializable que la UI puede mostrar sin filtrar detalles internos.
 */
export type AdminActionSuccess<TData = null> = {
  ok: true;
  message: string;
  data: TData;
};

export type AdminActionFailure = {
  ok: false;
  message: string;
  fieldErrors?: Record<string, string[]>;
};

export type AdminActionResult<TData = null> =
  | AdminActionSuccess<TData>
  | AdminActionFailure;

export function actionSuccess<TData = null>(
  message: string,
  data: TData = null as TData,
): AdminActionSuccess<TData> {
  return { ok: true, message, data };
}

export function actionFailure(
  message: string,
  fieldErrors?: Record<string, string[]>,
): AdminActionFailure {
  return fieldErrors ? { ok: false, message, fieldErrors } : { ok: false, message };
}

/** Convierte los issues de Zod en `Record<ruta, mensajes[]>`. */
export function fieldErrorsFromZod(error: ZodError): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.map((segment) => String(segment)).join(".") || "_form";
    (result[key] ??= []).push(issue.message);
  }
  return result;
}

export function validationFailure(error: ZodError): AdminActionFailure {
  return actionFailure(
    "Revisa los campos marcados: hay datos incompletos o con formato inválido.",
    fieldErrorsFromZod(error),
  );
}

/**
 * Traduce cualquier excepción de una acción a un resultado mostrable.
 *
 * - `AuthorizationError`: mensaje de permisos (no es un fallo del sistema).
 * - `ZodError`: errores por campo.
 * - Resto: se registra en el log y se devuelve un mensaje genérico; nunca se
 *   expone el error interno al cliente.
 */
export function failureFromError(
  error: unknown,
  context: string,
): AdminActionFailure {
  if (error instanceof AuthorizationError) {
    return actionFailure(error.message);
  }
  if (error instanceof ZodError) {
    return validationFailure(error);
  }

  logger.error(`Falló la acción administrativa: ${context}`, {
    error: error instanceof Error ? error.message : String(error),
  });
  return actionFailure(
    "No fue posible completar la operación. Inténtalo de nuevo; si el problema persiste, revisa los registros del servidor.",
  );
}
