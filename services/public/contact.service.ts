import { z } from "zod";

import { logger } from "@/lib/logger";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import type { RequestContext } from "@/lib/auth/request-context";
import { siteConfig } from "@/lib/site";
import {
  createContactMessage,
  type ContactMessageInput,
} from "@/repositories/content.repository";

/**
 * Formulario de contacto público.
 *
 * - Valida con Zod en el servidor (nunca se confía en el navegador).
 * - Honeypot `empresa`: si viene relleno, se descarta el envío en silencio y se
 *   devuelve el mismo mensaje de éxito para no dar pistas a los bots.
 * - Rate limit por IP hasheada (en memoria, ventana de una hora).
 * - Persiste en `ContactMessage` para que el panel administrativo lo gestione.
 *
 * LIMITACIÓN DECLARADA: este flujo **no envía correo**. El envío real requiere
 * configurar SMTP (`MAIL_TRANSPORT=smtp` + `SMTP_*` en `.env`); mientras no
 * exista un buzón operativo, los mensajes quedan solo en base de datos. No se
 * simula un envío que no ocurre.
 */

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Ingresa un correo electrónico válido." }));

const contactTypes = [
  "CONTACT",
  "SUGGESTION",
  "ERROR_REPORT",
  "DATA_CORRECTION",
] as const;

export const contactFormSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "Escribe tu nombre (mínimo 2 caracteres).")
    .max(120, "El nombre es demasiado largo."),
  email: emailSchema,
  tipo: z.enum(contactTypes, { error: "Selecciona un tipo de mensaje." }),
  asunto: z
    .string()
    .trim()
    .max(160, "El asunto no puede superar 160 caracteres.")
    .optional()
    .transform((value) => (value === "" ? undefined : value)),
  mensaje: z
    .string()
    .trim()
    .min(20, "Cuéntanos con al menos 20 caracteres para poder ayudarte.")
    .max(5000, "El mensaje no puede superar 5000 caracteres."),
  acepta: z.literal("si", {
    error: "Debes autorizar el tratamiento de datos para enviar el mensaje.",
  }),
  /** Honeypot: un humano no lo ve ni lo rellena. */
  empresa: z.string().max(0).optional(),
});

export type ContactFormValues = z.input<typeof contactFormSchema>;

export type ContactFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<keyof ContactFormValues, string>>;
  /** Valores seguros para repoblar el formulario cuando hay errores. */
  values?: {
    nombre: string;
    email: string;
    tipo: string;
    asunto: string;
    mensaje: string;
  };
};

export const initialContactFormState: ContactFormState = { status: "idle" };

const SUCCESS_MESSAGE = `Recibimos tu mensaje. ${siteConfig.contactResponseTime} Mientras tanto, puedes consultar las preguntas frecuentes de las calculadoras.`;

const GENERIC_ERROR =
  "No pudimos registrar tu mensaje. Inténtalo de nuevo en unos minutos o escríbenos directamente al correo de contacto.";

function fieldErrorsFrom(error: z.ZodError): ContactFormState["fieldErrors"] {
  const errors: Partial<Record<keyof ContactFormValues, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in errors)) {
      errors[key as keyof ContactFormValues] = issue.message;
    }
  }
  return errors;
}

function readValues(formData: FormData): ContactFormState["values"] {
  return {
    nombre: String(formData.get("nombre") ?? "").slice(0, 120),
    email: String(formData.get("email") ?? "").slice(0, 200),
    tipo: String(formData.get("tipo") ?? "CONTACT").slice(0, 40),
    asunto: String(formData.get("asunto") ?? "").slice(0, 160),
    mensaje: String(formData.get("mensaje") ?? "").slice(0, 5000),
  };
}

export async function submitContactMessage(
  formData: FormData,
  context: RequestContext,
): Promise<ContactFormState> {
  const raw = {
    nombre: formData.get("nombre"),
    email: formData.get("email"),
    tipo: formData.get("tipo"),
    asunto: formData.get("asunto"),
    mensaje: formData.get("mensaje"),
    acepta: formData.get("acepta"),
    empresa: formData.get("empresa"),
  };

  // Honeypot: descarte silencioso con la misma respuesta que un envío válido.
  if (typeof raw.empresa === "string" && raw.empresa.trim() !== "") {
    logger.warn("Formulario de contacto descartado por honeypot");
    return { status: "success", message: SUCCESS_MESSAGE };
  }

  // Normaliza los campos de texto antes de validar para que Zod no reciba
  // `File` u otros tipos que un formulario manipulado pudiera colar.
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === "empresa") continue;
    if (typeof value === "string") normalized[key] = value;
  }

  const parsed = contactFormSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa los campos marcados.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: readValues(formData),
    };
  }

  const limit = rateLimit(
    `contact:${context.ipHash ?? "anonimo"}`,
    RATE_LIMITS.contact,
  );
  if (!limit.ok) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterMs / 60000));
    return {
      status: "error",
      message: `Recibimos varios mensajes desde tu conexión. Inténtalo de nuevo en ${minutes} minuto${minutes === 1 ? "" : "s"}.`,
      values: readValues(formData),
    };
  }

  const payload: ContactMessageInput = {
    type: parsed.data.tipo,
    name: parsed.data.nombre,
    email: parsed.data.email,
    subject: parsed.data.asunto ?? null,
    message: parsed.data.mensaje,
    ipHash: context.ipHash,
  };

  try {
    await createContactMessage(payload);
    logger.info("Mensaje de contacto registrado", {
      type: payload.type,
      hasSubject: Boolean(payload.subject),
    });
    return { status: "success", message: SUCCESS_MESSAGE };
  } catch (error) {
    logger.error("No se pudo registrar el mensaje de contacto", {
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: GENERIC_ERROR,
      values: readValues(formData),
    };
  }
}
