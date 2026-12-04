import { serverEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

/**
 * Envío de correo transaccional.
 *
 * Transportes (`MAIL_TRANSPORT`):
 * - `console`: solo para desarrollo; escribe el mensaje (incluido el enlace) en
 *   el log estructurado. En producción se degrada a un aviso sin cuerpo para no
 *   filtrar tokens en los logs.
 * - `smtp`: nodemailer cargado de forma perezosa; si falta configuración lanza
 *   un error claro. Las credenciales nunca se registran.
 *
 * El cuerpo siempre lo construye la capa de dominio (`password-reset.ts`); este
 * módulo no conoce tokens de un solo uso.
 */

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type MailSendResult = {
  transport: "console" | "smtp";
  delivered: boolean;
};

type SmtpTransporter = {
  sendMail: (message: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html?: string;
  }) => Promise<unknown>;
};

let cachedTransporter: SmtpTransporter | null = null;

/** Quita saltos de línea de cabeceras para evitar inyección de cabeceras. */
function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

/** Enmascara el correo para los logs (`a***@dominio`). */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  if (!domain) return "***";
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}

async function getSmtpTransporter(): Promise<SmtpTransporter> {
  if (cachedTransporter) return cachedTransporter;

  const env = serverEnv();
  if (!env.SMTP_HOST) {
    throw new Error(
      "MAIL_TRANSPORT=smtp requiere SMTP_HOST, SMTP_PORT y credenciales SMTP_*",
    );
  }

  const { createTransport } = await import("nodemailer");
  cachedTransporter = createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? 587,
    secure: env.SMTP_SECURE,
    auth:
      env.SMTP_USER && env.SMTP_PASSWORD
        ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
        : undefined,
  }) as unknown as SmtpTransporter;

  return cachedTransporter;
}

/**
 * Envía un correo según el transporte configurado.
 * Lanza si el transporte SMTP falla: el llamador decide si el fallo es visible.
 */
export async function sendMail(message: MailMessage): Promise<MailSendResult> {
  const env = serverEnv();
  const to = sanitizeHeader(message.to);
  const subject = sanitizeHeader(message.subject);

  if (env.MAIL_TRANSPORT === "console") {
    if (env.NODE_ENV === "production") {
      // Regla de seguridad: en producción jamás se escribe el cuerpo (contiene
      // enlaces con tokens de un solo uso) en los logs.
      logger.warn("MAIL_TRANSPORT=console en producción: correo no enviado", {
        to: maskEmail(to),
        subject,
      });
      return { transport: "console", delivered: false };
    }

    logger.info("Correo simulado (MAIL_TRANSPORT=console)", {
      to,
      subject,
      text: message.text,
    });
    return { transport: "console", delivered: true };
  }

  const transporter = await getSmtpTransporter();
  await transporter.sendMail({
    from: env.MAIL_FROM,
    to,
    subject,
    text: message.text,
    html: message.html,
  });

  logger.info("Correo enviado por SMTP", { to: maskEmail(to), subject });
  return { transport: "smtp", delivered: true };
}

/** Escapa texto para interpolarlo en el cuerpo HTML de un correo. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
