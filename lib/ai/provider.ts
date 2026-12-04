/**
 * Contrato del proveedor de IA.
 *
 * Este módulo es **solo servidor**: lo consumen los servicios de IA y el worker,
 * nunca un componente cliente. La API key no forma parte de este contrato: el
 * adaptador concreto la recibe en su configuración y jamás la devuelve.
 *
 * El contrato permite sustituir DeepSeek por otro proveedor compatible con la
 * API de chat completions sin tocar la cola ni el worker.
 */

/** Rol de un mensaje en la conversación. */
export type AIMessageRole = "system" | "user" | "assistant";

export type AIMessage = {
  role: AIMessageRole;
  content: string;
};

/**
 * Códigos de error normalizados del adaptador.
 *
 * La UI y la cola deciden con el código, nunca con el texto: el texto es para
 * el operador y puede cambiar sin romper la lógica.
 */
export const AI_ERROR_CODES = [
  "unauthorized",
  "rate_limited",
  "timeout",
  "server_error",
  "invalid_response",
  "network_error",
  "not_configured",
] as const;

export type AIErrorCode = (typeof AI_ERROR_CODES)[number];

export type AIProviderErrorOptions = {
  /** Código HTTP del proveedor, si existió una respuesta. */
  status?: number;
  /** `true` si reintentar la misma llamada puede funcionar. */
  retryable?: boolean;
  /** Espera sugerida por el proveedor (`Retry-After`), en milisegundos. */
  retryAfterMs?: number | null;
  cause?: unknown;
};

/**
 * Error tipado del proveedor. Nunca incluye la API key ni el cuerpo completo
 * de la petición: solo un mensaje operativo corto y el código normalizado.
 */
export class AIProviderError extends Error {
  readonly code: AIErrorCode;
  readonly status: number | null;
  readonly retryable: boolean;
  readonly retryAfterMs: number | null;

  constructor(
    code: AIErrorCode,
    message: string,
    options: AIProviderErrorOptions = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AIProviderError";
    this.code = code;
    this.status = options.status ?? null;
    this.retryable = options.retryable ?? false;
    this.retryAfterMs = options.retryAfterMs ?? null;
  }

  /** Representación segura para logs, respuestas de API y auditoría. */
  toSafeJSON(): {
    code: AIErrorCode;
    message: string;
    status: number | null;
    retryable: boolean;
  } {
    return {
      code: this.code,
      message: this.message,
      status: this.status,
      retryable: this.retryable,
    };
  }
}

export function isAIProviderError(error: unknown): error is AIProviderError {
  return error instanceof AIProviderError;
}

/** `true` si el error proviene de una condición transitoria. */
export function isRetryableAIError(error: unknown): boolean {
  return isAIProviderError(error) && error.retryable;
}

/** Consumo de tokens reportado por el proveedor. */
export type AIUsageMetrics = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export function emptyUsage(): AIUsageMetrics {
  return { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
}

export type AIChatRequest = {
  messages: readonly AIMessage[];
  /** Sobrescribe la temperatura configurada para una llamada concreta. */
  temperature?: number;
  /** Sobrescribe el máximo de tokens configurado para una llamada concreta. */
  maxTokens?: number;
  /** `json` pide al proveedor una respuesta JSON cuando lo soporta. */
  responseFormat?: "text" | "json";
};

export type AIChatResponse = {
  /** Texto devuelto, ya validado como cadena no vacía. */
  content: string;
  /** Modelo efectivo que respondió (puede diferir del solicitado). */
  model: string;
  usage: AIUsageMetrics;
  latencyMs: number;
  finishReason: string | null;
};

/**
 * Interfaz mínima del proveedor. Se inyecta por constructor en los servicios y
 * se sustituye por un doble en las pruebas unitarias.
 */
export interface AIProvider {
  /** Identificador del proveedor (`deepseek`). */
  readonly key: string;
  /** Modelo configurado. */
  readonly model: string;
  chat(request: AIChatRequest): Promise<AIChatResponse>;
}

/** Mensajes en español de Colombia para mostrar al operador según el código. */
export function friendlyAIErrorMessage(error: unknown): string {
  if (!isAIProviderError(error)) {
    return "Ocurrió un error inesperado al llamar al proveedor de IA.";
  }

  switch (error.code) {
    case "unauthorized":
      return "El proveedor rechazó la API key. Verifícala en /admin/ia/configuracion.";
    case "rate_limited":
      return "El proveedor aplicó un límite de tasa. La llamada se reintentará más adelante.";
    case "timeout":
      return "El proveedor de IA no respondió dentro del tiempo configurado.";
    case "server_error":
      return "El proveedor de IA respondió con un error interno transitorio.";
    case "invalid_response":
      return "El proveedor devolvió una respuesta inválida o incompleta.";
    case "network_error":
      return "No fue posible conectar con el proveedor de IA.";
    case "not_configured":
      return "La IA no está configurada. Falta la API key o el proveedor está deshabilitado.";
  }
}
