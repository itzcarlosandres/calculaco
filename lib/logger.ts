/**
 * Registro estructurado (JSON) con redacción de datos sensibles.
 *
 * Reglas (docs/SECURITY.md):
 * - Nunca registrar contraseñas, tokens, API keys, cookies ni datos financieros
 *   introducidos por visitantes.
 * - Los identificadores personales se registran hasheados (privacyHash).
 */

type LogLevel = "debug" | "info" | "warn" | "error";

type LogContext = Record<string, unknown>;

const SENSITIVE_KEY =
  /(pass(word|wd)?|secret|token|api[-_]?key|authorization|cookie|session|credit[-_]?card|salary|salario|ingreso|deuda)/i;

const MAX_DEPTH = 4;

function redact(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return "[profundidad máxima]";
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redact(item, depth + 1));
  }
  if (typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_KEY.test(key) ? "[redactado]" : redact(item, depth + 1);
    }
    return result;
  }
  if (typeof value === "string" && value.length > 2000) {
    return `${value.slice(0, 2000)}…[truncado]`;
  }
  return value;
}

function emit(level: LogLevel, message: string, context?: LogContext): void {
  const entry = {
    level,
    time: new Date().toISOString(),
    message,
    ...(context ? { context: redact(context) } : {}),
  };

  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const logger = {
  debug(message: string, context?: LogContext) {
    if (process.env.NODE_ENV !== "production") emit("debug", message, context);
  },
  info(message: string, context?: LogContext) {
    emit("info", message, context);
  },
  warn(message: string, context?: LogContext) {
    emit("warn", message, context);
  },
  error(message: string, context?: LogContext) {
    emit("error", message, context);
  },
  /** Logger con contexto fijo (p. ej. `logger.child({ scope: "worker" })`). */
  child(base: LogContext) {
    return {
      debug: (message: string, context?: LogContext) =>
        logger.debug(message, { ...base, ...context }),
      info: (message: string, context?: LogContext) =>
        logger.info(message, { ...base, ...context }),
      warn: (message: string, context?: LogContext) =>
        logger.warn(message, { ...base, ...context }),
      error: (message: string, context?: LogContext) =>
        logger.error(message, { ...base, ...context }),
    };
  },
};

export type Logger = typeof logger;
