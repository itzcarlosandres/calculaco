import { z } from "zod";

/**
 * Validación de variables de entorno del servidor.
 *
 * Se valida de forma perezosa (en el primer acceso) para que el build no falle
 * por variables que solo necesita el runtime, y para dar errores claros en
 * producción cuando falta una credencial.
 */

const booleanFromString = z
  .string()
  .transform((value) => value.trim().toLowerCase() === "true");

const serverSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL es obligatoria"),
  TEST_DATABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3200"),
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET debe tener al menos 32 caracteres"),
  AUTH_URL: z.string().url().optional(),
  AUTH_TRUST_HOST: booleanFromString.default(true),
  AUTH_SESSION_MAX_AGE: z.coerce.number().int().positive().default(28800),
  APP_ENCRYPTION_KEY: z.string().min(1, "APP_ENCRYPTION_KEY es obligatoria"),
  APP_ENCRYPTION_KEY_PREVIOUS: z.string().optional(),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(12).optional(),
  ADMIN_NAME: z.string().optional(),
  SEED_TEST_ADMIN: booleanFromString.default(false),
  TEST_ADMIN_EMAIL: z.string().email().optional(),
  TEST_ADMIN_PASSWORD: z.string().optional(),
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_BASE_URL: z.string().url().default("https://api.deepseek.com"),
  DEEPSEEK_MODEL: z.string().default("deepseek-chat"),
  MEDIA_ROOT: z.string().default("./storage/media"),
  BACKUP_ROOT: z.string().default("./storage/backups"),
  PG_DUMP_BIN: z.string().default("pg_dump"),
  PG_RESTORE_BIN: z.string().default("pg_restore"),
  MAIL_TRANSPORT: z.enum(["console", "smtp"]).default("console"),
  MAIL_FROM: z.string().default("CalculaCO <no-reply@calculaco.local>"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().optional(),
  SMTP_SECURE: booleanFromString.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  GA4_MEASUREMENT_ID: z.string().optional(),
  ADSENSE_PUBLISHER_ID: z.string().optional(),
  ADSENSE_ENABLED: booleanFromString.default(false),
  GOOGLE_SEARCH_CONSOLE_SITE: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

/**
 * Marcadores SOLO para `next build`.
 *
 * Algunos despliegues (cPanel, Dokploy sin build args) compilan sin variables de
 * entorno. La app no debe romperse en la fase de recolección de páginas: se usan
 * valores de marcador para compilar y el runtime sigue siendo estricto (si falta
 * una credencial real, el proceso falla al primer uso con un mensaje claro).
 */
const BUILD_PLACEHOLDERS = {
  DATABASE_URL:
    "postgresql://build:build@127.0.0.1:5432/calculaco_build?schema=public",
  AUTH_SECRET: "build-only-placeholder-not-a-real-secret-0000000000",
  APP_ENCRYPTION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
} as const;

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached) return cached;

  const parsed = serverSchema.safeParse(process.env);

  if (!parsed.success) {
    if (isBuildPhase()) {
      const patched = serverSchema.safeParse({
        ...BUILD_PLACEHOLDERS,
        ...process.env,
      });

      if (patched.success) {
        console.warn(
          "[env] Build sin variables de entorno completas: se usan marcadores solo para compilar. " +
            "Configura DATABASE_URL, AUTH_SECRET y APP_ENCRYPTION_KEY en el runtime.",
        );
        cached = patched.data;
        return cached;
      }
    }

    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(raíz)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Variables de entorno inválidas → ${details}`);
  }

  if (
    parsed.data.NODE_ENV === "production" &&
    parsed.data.APP_ENCRYPTION_KEY.length < 32
  ) {
    throw new Error(
      "APP_ENCRYPTION_KEY debe ser una clave de 32 bytes (base64) en producción",
    );
  }

  cached = parsed.data;
  return cached;
}

/** Valores públicos: seguros para el cliente (no contienen secretos). */
export function publicEnv() {
  return {
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3200",
    nodeEnv: process.env.NODE_ENV ?? "development",
  };
}

/** Sitio canónico sin barra final. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3200").replace(
    /\/+$/,
    "",
  );
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}
