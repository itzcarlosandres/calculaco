import { logger } from "@/lib/logger";

import {
  AIProviderError,
  emptyUsage,
  type AIChatRequest,
  type AIChatResponse,
  type AIProvider,
  type AIUsageMetrics,
} from "./provider";

/**
 * Adaptador real de DeepSeek (API compatible con OpenAI Chat Completions).
 *
 * Decisiones de seguridad y robustez:
 * - La API key solo viaja en la cabecera `Authorization`; nunca se registra ni
 *   se incluye en errores.
 * - Los logs no contienen mensajes ni contenido: solo modelo, estado, latencia y
 *   conteos de tokens.
 * - Se reintenta **solo** en condiciones transitorias (429, 5xx, timeout o fallo
 *   de red) con backoff exponencial y jitter. Un 400, un 401 o un JSON inválido
 *   no se reintentan.
 * - Cada intento tiene su propio `AbortSignal.timeout(timeoutMs)`.
 */

export type DeepSeekConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  temperature?: number | null;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
};

export type DeepSeekDependencies = {
  /** Inyectable en pruebas; por defecto el `fetch` global. */
  fetchImpl?: typeof fetch;
  /** Inyectable en pruebas para no esperar el backoff real. */
  sleep?: (ms: number) => Promise<void>;
  /** Fuente de jitter inyectable (pruebas deterministas). */
  random?: () => number;
  /** Reloj inyectable para medir latencia. */
  now?: () => number;
};

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-chat";
const DEFAULT_MAX_TOKENS = 2048;
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_RETRIES = 2;

const RETRY_BASE_DELAY_MS = 500;
const RETRY_MAX_DELAY_MS = 8_000;
const MAX_RETRY_AFTER_MS = 30_000;
const MAX_CONTENT_CHARS = 200_000;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Normaliza la URL base: sin barra final, solo http(s) y con host. */
export function normalizeBaseUrl(rawBaseUrl: string): string {
  const candidate = (rawBaseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new AIProviderError(
      "not_configured",
      "La URL base del proveedor de IA no es válida.",
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new AIProviderError(
      "not_configured",
      "La URL base del proveedor debe usar http o https.",
    );
  }

  if (!parsed.hostname) {
    throw new AIProviderError(
      "not_configured",
      "La URL base del proveedor no incluye un host válido.",
    );
  }

  return candidate;
}

/**
 * Retardo de backoff exponencial con jitter. `attempt` es 0 para el primer
 * reintento. Si el proveedor envió `Retry-After`, se respeta como mínimo.
 */
export function computeBackoffDelayMs(options: {
  attempt: number;
  retryAfterMs?: number | null;
  random?: () => number;
}): number {
  const attempt = Math.max(0, Math.trunc(options.attempt));
  const exponential = Math.min(
    RETRY_BASE_DELAY_MS * 2 ** attempt,
    RETRY_MAX_DELAY_MS,
  );
  const random = options.random ?? Math.random;
  const jitter = Math.floor(exponential * 0.25 * Math.max(0, random()));
  const computed = Math.min(exponential + jitter, RETRY_MAX_DELAY_MS);

  if (options.retryAfterMs !== null && options.retryAfterMs !== undefined) {
    if (options.retryAfterMs > 0) {
      return Math.min(Math.max(options.retryAfterMs, computed), MAX_RETRY_AFTER_MS);
    }
  }

  return computed;
}

function isTimeoutOrAbort(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const name = (error as { name?: unknown }).name;
  return name === "TimeoutError" || name === "AbortError";
}

function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1000), MAX_RETRY_AFTER_MS);
  }

  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  const delta = date - Date.now();
  if (delta <= 0) return 0;
  return Math.min(delta, MAX_RETRY_AFTER_MS);
}

function mapHttpStatus(status: number, headers: Headers): AIProviderError {
  const retryAfterMs = parseRetryAfterMs(headers.get("retry-after"));

  if (status === 401 || status === 403) {
    return new AIProviderError(
      "unauthorized",
      `El proveedor rechazó la autenticación (HTTP ${status}).`,
      { status, retryable: false },
    );
  }

  if (status === 429) {
    return new AIProviderError(
      "rate_limited",
      "El proveedor limitó la tasa de solicitudes (HTTP 429).",
      { status, retryable: true, retryAfterMs },
    );
  }

  if (status >= 500) {
    return new AIProviderError(
      "server_error",
      `El proveedor respondió con un error interno (HTTP ${status}).`,
      { status, retryable: true, retryAfterMs },
    );
  }

  return new AIProviderError(
    "invalid_response",
    `El proveedor rechazó la solicitud (HTTP ${status}).`,
    { status, retryable: false },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toTokenCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0;
  return Math.trunc(value);
}

function readUsage(value: unknown): AIUsageMetrics {
  if (!isRecord(value)) return emptyUsage();
  const promptTokens = toTokenCount(value.prompt_tokens);
  const completionTokens = toTokenCount(value.completion_tokens);
  const total = toTokenCount(value.total_tokens);
  return {
    promptTokens,
    completionTokens,
    totalTokens: total > 0 ? total : promptTokens + completionTokens,
  };
}

type ParsedCompletion = Omit<AIChatResponse, "latencyMs">;

export class DeepSeekProvider implements AIProvider {
  readonly key = "deepseek";
  readonly model: string;

  private readonly apiKey: string;
  private readonly endpoint: string;
  private readonly temperature: number | null;
  private readonly maxTokens: number;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly random: () => number;
  private readonly now: () => number;

  constructor(config: DeepSeekConfig, dependencies: DeepSeekDependencies = {}) {
    const apiKey = (config.apiKey ?? "").trim();
    if (!apiKey) {
      throw new AIProviderError(
        "not_configured",
        "Falta la API key del proveedor de IA.",
      );
    }

    const baseUrl = normalizeBaseUrl(config.baseUrl);
    this.apiKey = apiKey;
    this.endpoint = `${baseUrl}/chat/completions`;
    this.model = (config.model ?? "").trim() || DEFAULT_MODEL;
    this.temperature =
      typeof config.temperature === "number" && Number.isFinite(config.temperature)
        ? Math.min(Math.max(config.temperature, 0), 2)
        : null;
    this.maxTokens =
      Number.isFinite(config.maxTokens) && config.maxTokens > 0
        ? Math.trunc(config.maxTokens)
        : DEFAULT_MAX_TOKENS;
    this.timeoutMs =
      Number.isFinite(config.timeoutMs) && config.timeoutMs > 0
        ? Math.trunc(config.timeoutMs)
        : DEFAULT_TIMEOUT_MS;
    this.maxRetries =
      Number.isFinite(config.maxRetries) && config.maxRetries >= 0
        ? Math.trunc(config.maxRetries)
        : DEFAULT_MAX_RETRIES;
    this.fetchImpl = dependencies.fetchImpl ?? fetch;
    this.sleep = dependencies.sleep ?? defaultSleep;
    this.random = dependencies.random ?? Math.random;
    this.now = dependencies.now ?? Date.now;
  }

  async chat(request: AIChatRequest): Promise<AIChatResponse> {
    if (request.messages.length === 0) {
      throw new AIProviderError(
        "invalid_response",
        "La solicitud de IA no contiene mensajes.",
      );
    }

    const maxTokens = request.maxTokens ?? this.maxTokens;
    const temperature = request.temperature ?? this.temperature;

    const payload = {
      model: this.model,
      messages: request.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
      stream: false,
      ...(temperature === null ? {} : { temperature }),
      ...(maxTokens > 0 ? { max_tokens: maxTokens } : {}),
      ...(request.responseFormat === "json"
        ? { response_format: { type: "json_object" } }
        : {}),
    };

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      const startedAt = this.now();
      let response: Response;

      try {
        response = await this.fetchImpl(this.endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
            authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (error) {
        const timeout = isTimeoutOrAbort(error);
        const wrapped = new AIProviderError(
          timeout ? "timeout" : "network_error",
          timeout
            ? "El proveedor de IA no respondió dentro del tiempo configurado."
            : "No fue posible conectar con el proveedor de IA.",
          { retryable: true, cause: error },
        );

        if (attempt < this.maxRetries) {
          const delayMs = computeBackoffDelayMs({
            attempt,
            random: this.random,
          });
          this.logRetry(attempt, wrapped, delayMs);
          await this.sleep(delayMs);
          continue;
        }

        logger.warn("Llamada a DeepSeek fallida", {
          provider: this.key,
          model: this.model,
          code: wrapped.code,
          attempt: attempt + 1,
        });
        throw wrapped;
      }

      if (!response.ok) {
        const providerError = mapHttpStatus(response.status, response.headers);

        if (providerError.retryable && attempt < this.maxRetries) {
          const delayMs = computeBackoffDelayMs({
            attempt,
            retryAfterMs: providerError.retryAfterMs,
            random: this.random,
          });
          this.logRetry(attempt, providerError, delayMs);
          await this.sleep(delayMs);
          continue;
        }

        logger.warn("Llamada a DeepSeek fallida", {
          provider: this.key,
          model: this.model,
          code: providerError.code,
          status: providerError.status,
          attempt: attempt + 1,
        });
        throw providerError;
      }

      const parsed = await this.parseCompletion(response);
      const latencyMs = Math.max(0, this.now() - startedAt);

      // Registro seguro: sin mensajes, sin prompt, sin API key.
      logger.info("Llamada a DeepSeek completada", {
        provider: this.key,
        model: parsed.model,
        status: response.status,
        latencyMs,
        usageIn: parsed.usage.promptTokens,
        usageOut: parsed.usage.completionTokens,
        contentChars: parsed.content.length,
        attempt: attempt + 1,
      });

      return { ...parsed, latencyMs };
    }

    throw new AIProviderError(
      "server_error",
      "El proveedor de IA no respondió después de los reintentos.",
      { retryable: false },
    );
  }

  private logRetry(attempt: number, error: AIProviderError, delayMs: number): void {
    logger.warn("Reintentando llamada al proveedor de IA", {
      provider: this.key,
      model: this.model,
      code: error.code,
      status: error.status,
      attempt: attempt + 1,
      delayMs,
    });
  }

  private async parseCompletion(response: Response): Promise<ParsedCompletion> {
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new AIProviderError(
        "invalid_response",
        "El proveedor devolvió un cuerpo que no es JSON válido.",
        { status: response.status, retryable: false },
      );
    }

    if (!isRecord(json)) {
      throw new AIProviderError(
        "invalid_response",
        "El proveedor devolvió una estructura inesperada.",
        { status: response.status, retryable: false },
      );
    }

    const choices = json.choices;
    if (!Array.isArray(choices) || choices.length === 0) {
      throw new AIProviderError(
        "invalid_response",
        "El proveedor no devolvió ninguna opción de respuesta.",
        { status: response.status, retryable: false },
      );
    }

    const first: unknown = choices[0];
    if (!isRecord(first)) {
      throw new AIProviderError(
        "invalid_response",
        "El proveedor devolvió una opción de respuesta inválida.",
        { status: response.status, retryable: false },
      );
    }

    const message = first.message;
    if (!isRecord(message) || typeof message.content !== "string") {
      throw new AIProviderError(
        "invalid_response",
        "El proveedor no devolvió contenido de texto.",
        { status: response.status, retryable: false },
      );
    }

    const content = message.content;
    if (content.trim() === "") {
      throw new AIProviderError(
        "invalid_response",
        "El proveedor devolvió una respuesta vacía.",
        { status: response.status, retryable: false },
      );
    }

    const model =
      typeof json.model === "string" && json.model.trim() !== ""
        ? json.model
        : this.model;

    const finishReason =
      typeof first.finish_reason === "string" ? first.finish_reason : null;

    return {
      content: content.slice(0, MAX_CONTENT_CHARS),
      model,
      usage: readUsage(json.usage),
      finishReason,
    };
  }
}

/** Fábrica del adaptador; permite inyectar dependencias en pruebas. */
export function createDeepSeekProvider(
  config: DeepSeekConfig,
  dependencies: DeepSeekDependencies = {},
): DeepSeekProvider {
  return new DeepSeekProvider(config, dependencies);
}
