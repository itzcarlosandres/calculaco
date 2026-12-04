import type { AIProvider as AIProviderRow, PrismaClient } from "@prisma/client";

import { encryptSecret, keyFingerprint, tryDecryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

import {
  createDeepSeekProvider,
  normalizeBaseUrl,
  type DeepSeekDependencies,
} from "./deepseek";
import {
  AIProviderError,
  friendlyAIErrorMessage,
  isAIProviderError,
  type AIErrorCode,
} from "./provider";

/**
 * Lectura y escritura de la configuración del proveedor de IA (`AIProvider`).
 *
 * Seguridad:
 * - `apiKeyEncrypted` se cifra con AES-256-GCM (`lib/crypto.ts`). La clave en
 *   claro solo vive en memoria del servidor durante una llamada al proveedor.
 * - La UI recibe únicamente `maskKey(apiKeyLast4)` (`****1234`).
 * - `testConnection()` no llama a la red si falta la clave: devuelve el estado
 *   "no configurada" y deja constancia en `lastCheck*`.
 */

export const AI_PROVIDER_KEY = "deepseek";

const MIN_TIMEOUT_MS = 5_000;
const MAX_TIMEOUT_MS = 300_000;
const MIN_MAX_TOKENS = 64;
const MAX_MAX_TOKENS = 32_768;
const TEST_TIMEOUT_LIMIT_MS = 15_000;
const MAX_CHECK_MESSAGE_CHARS = 500;

/** Cliente mínimo necesario (facilita dobles en pruebas). */
export type AiSettingsDb = Pick<PrismaClient, "aIProvider">;

export type AIProviderConfigurationIssue =
  | "missing"
  | "no-key"
  | "unreadable-key"
  | "invalid-base-url"
  | "disabled";

export type AIProviderSnapshot = {
  row: AIProviderRow | null;
  /** Clave descifrada; `null` si no hay o no se pudo descifrar. */
  apiKey: string | null;
  /** `true` solo si hay clave legible y el proveedor está habilitado. */
  configured: boolean;
  issue: AIProviderConfigurationIssue | null;
};

export type AIProviderAdminView = {
  key: string;
  name: string;
  baseUrl: string;
  model: string;
  temperature: number | null;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  isEnabled: boolean;
  dailyBudgetUsd: number | null;
  monthlyBudgetUsd: number | null;
  hasApiKey: boolean;
  /** `****1234` o `null` si no hay clave. */
  apiKeyMasked: string | null;
  configured: boolean;
  issue: AIProviderConfigurationIssue | null;
  lastCheckAt: string | null;
  lastCheckOk: boolean | null;
  lastCheckMessage: string | null;
};

export type SaveProviderSettingsInput = {
  baseUrl: string;
  model: string;
  temperature: number | null;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  isEnabled: boolean;
  dailyBudgetUsd: number | null;
  monthlyBudgetUsd: number | null;
  /** Si se envía una cadena no vacía, se cifra y reemplaza la clave actual. */
  apiKey?: string | null;
};

export type TestConnectionResult =
  | {
      ok: true;
      message: string;
      latencyMs: number;
      model: string;
      /** Muestra corta de la respuesta; nunca contiene la API key. */
      sample: string | null;
      checkedAt: string;
    }
  | {
      ok: false;
      code: AIErrorCode | "missing";
      message: string;
      checkedAt: string | null;
      latencyMs?: number;
    };

function decimalToNumber(
  value: number | string | { toString(): string } | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const parsed = Number(value.toString());
  return Number.isFinite(parsed) ? parsed : null;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(Math.max(Math.trunc(value), min), max);
}

function clampNumber(
  value: number | null,
  min: number,
  max: number,
): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return Math.min(Math.max(value, min), max);
}

/**
 * Enmascara los últimos cuatro caracteres de la API key. La UI nunca recibe la
 * clave completa ni el texto cifrado.
 */
export function maskKey(last4: string | null | undefined): string | null {
  const clean = (last4 ?? "").trim();
  if (!clean) return null;
  return `****${clean.slice(-4)}`;
}

/** Configuración concreta del adaptador a partir de la fila y la clave. */
export function buildDeepSeekConfig(
  row: AIProviderRow,
  apiKey: string,
): {
  apiKey: string;
  baseUrl: string;
  model: string;
  temperature: number | null;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
} {
  return {
    apiKey,
    baseUrl: row.baseUrl,
    model: row.model,
    temperature: decimalToNumber(row.temperature),
    maxTokens: clampInt(row.maxTokens, MIN_MAX_TOKENS, MAX_MAX_TOKENS, 2048),
    timeoutMs: clampInt(row.timeoutMs, MIN_TIMEOUT_MS, MAX_TIMEOUT_MS, 60_000),
    maxRetries: clampInt(row.maxRetries, 0, 5, 2),
  };
}

export async function getProviderRow(
  db: AiSettingsDb = prisma,
): Promise<AIProviderRow | null> {
  return db.aIProvider.findUnique({ where: { key: AI_PROVIDER_KEY } });
}

/**
 * Resuelve la fila y descifra la clave. Nunca lanza por una clave corrupta:
 * devuelve `issue: "unreadable-key"` para que la UI pida configurarla de nuevo.
 */
export async function getProviderSnapshot(
  db: AiSettingsDb = prisma,
): Promise<AIProviderSnapshot> {
  const row = await getProviderRow(db);
  if (!row) {
    return { row: null, apiKey: null, configured: false, issue: "missing" };
  }

  if (!row.apiKeyEncrypted) {
    return { row, apiKey: null, configured: false, issue: "no-key" };
  }

  const apiKey = tryDecryptSecret(row.apiKeyEncrypted);
  if (!apiKey) {
    return { row, apiKey: null, configured: false, issue: "unreadable-key" };
  }

  try {
    normalizeBaseUrl(row.baseUrl);
  } catch {
    return { row, apiKey, configured: false, issue: "invalid-base-url" };
  }

  if (!row.isEnabled) {
    return { row, apiKey, configured: false, issue: "disabled" };
  }

  return { row, apiKey, configured: true, issue: null };
}

/** Vista segura para el panel: sin clave ni texto cifrado. */
export function toProviderAdminView(
  row: AIProviderRow,
  snapshot: AIProviderSnapshot,
): AIProviderAdminView {
  return {
    key: row.key,
    name: row.name,
    baseUrl: row.baseUrl,
    model: row.model,
    temperature: decimalToNumber(row.temperature),
    maxTokens: row.maxTokens,
    timeoutMs: row.timeoutMs,
    maxRetries: row.maxRetries,
    isEnabled: row.isEnabled,
    dailyBudgetUsd: decimalToNumber(row.dailyBudgetUsd),
    monthlyBudgetUsd: decimalToNumber(row.monthlyBudgetUsd),
    hasApiKey: Boolean(row.apiKeyEncrypted),
    apiKeyMasked: maskKey(row.apiKeyLast4),
    configured: snapshot.configured,
    issue: snapshot.issue,
    lastCheckAt: row.lastCheckAt?.toISOString() ?? null,
    lastCheckOk: row.lastCheckOk,
    lastCheckMessage: row.lastCheckMessage,
  };
}

export async function getProviderAdminView(
  db: AiSettingsDb = prisma,
): Promise<AIProviderAdminView | null> {
  const snapshot = await getProviderSnapshot(db);
  if (!snapshot.row) return null;
  return toProviderAdminView(snapshot.row, snapshot);
}

/**
 * Guarda la configuración del proveedor. Si `apiKey` viene con contenido, se
 * cifra; si viene vacía o ausente, se conserva la clave actual.
 */
export async function saveProviderSettings(
  input: SaveProviderSettingsInput,
  db: AiSettingsDb = prisma,
): Promise<AIProviderRow> {
  const apiKey = (input.apiKey ?? "").trim();
  const baseUrl = normalizeBaseUrl(input.baseUrl);
  const model = input.model.trim() || "deepseek-chat";

  const shared = {
    baseUrl,
    model,
    temperature: clampNumber(input.temperature, 0, 2),
    maxTokens: clampInt(input.maxTokens, MIN_MAX_TOKENS, MAX_MAX_TOKENS, 2048),
    timeoutMs: clampInt(input.timeoutMs, MIN_TIMEOUT_MS, MAX_TIMEOUT_MS, 60_000),
    maxRetries: clampInt(input.maxRetries, 0, 5, 2),
    isEnabled: input.isEnabled,
    dailyBudgetUsd: clampNumber(input.dailyBudgetUsd, 0, 1_000_000),
    monthlyBudgetUsd: clampNumber(input.monthlyBudgetUsd, 0, 10_000_000),
    // Cambiar la configuración invalida la última prueba de conexión.
    lastCheckAt: null,
    lastCheckOk: null,
    lastCheckMessage: null,
  };

  if (apiKey) {
    return db.aIProvider.upsert({
      where: { key: AI_PROVIDER_KEY },
      create: {
        key: AI_PROVIDER_KEY,
        name: "DeepSeek",
        ...shared,
        apiKeyEncrypted: encryptSecret(apiKey),
        apiKeyLast4: keyFingerprint(apiKey),
      },
      update: {
        ...shared,
        apiKeyEncrypted: encryptSecret(apiKey),
        apiKeyLast4: keyFingerprint(apiKey),
      },
    });
  }

  return db.aIProvider.upsert({
    where: { key: AI_PROVIDER_KEY },
    create: {
      key: AI_PROVIDER_KEY,
      name: "DeepSeek",
      ...shared,
    },
    update: shared,
  });
}

/**
 * Elimina la API key y deshabilita el proveedor. No se puede generar contenido
 * sin clave: dejar `isEnabled` en `true` sería un estado inconsistente.
 */
export async function clearProviderApiKey(
  db: AiSettingsDb = prisma,
): Promise<AIProviderRow | null> {
  const row = await getProviderRow(db);
  if (!row) return null;

  return db.aIProvider.update({
    where: { id: row.id },
    data: {
      apiKeyEncrypted: null,
      apiKeyLast4: null,
      isEnabled: false,
      lastCheckAt: null,
      lastCheckOk: null,
      lastCheckMessage: null,
    },
  });
}

/** Registra el resultado de la última comprobación de conexión. */
export async function recordProviderCheck(
  result: { ok: boolean; message: string },
  db: AiSettingsDb = prisma,
): Promise<void> {
  try {
    await db.aIProvider.update({
      where: { key: AI_PROVIDER_KEY },
      data: {
        lastCheckAt: new Date(),
        lastCheckOk: result.ok,
        lastCheckMessage: result.message.slice(0, MAX_CHECK_MESSAGE_CHARS),
      },
    });
  } catch (error) {
    logger.warn("No se pudo registrar la comprobación del proveedor de IA", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export type TestConnectionDependencies = DeepSeekDependencies & {
  db?: AiSettingsDb;
};

/**
 * Prueba de conexión real: hace una llamada mínima al proveedor.
 *
 * Si no hay API key **no se llama a la red**: se registra el estado "no
 * configurada" y se devuelve el motivo.
 */
export async function testConnection(
  dependencies: TestConnectionDependencies = {},
): Promise<TestConnectionResult> {
  const db = dependencies.db ?? prisma;
  const snapshot = await getProviderSnapshot(db);
  const checkedAt = new Date().toISOString();

  if (!snapshot.row) {
    return {
      ok: false,
      code: "missing",
      message:
        "El proveedor de IA no está inicializado en la base de datos. Ejecuta el seed.",
      checkedAt: null,
    };
  }

  if (!snapshot.apiKey) {
    const message =
      snapshot.issue === "unreadable-key"
        ? "La API key guardada no se pudo descifrar. Vuelve a guardarla."
        : "Sin API key configurada: no se realizó ninguna llamada de red.";
    await recordProviderCheck({ ok: false, message }, db);
    return { ok: false, code: "not_configured", message, checkedAt };
  }

  try {
    const provider = createDeepSeekProvider(
      {
        ...buildDeepSeekConfig(snapshot.row, snapshot.apiKey),
        timeoutMs: Math.min(snapshot.row.timeoutMs, TEST_TIMEOUT_LIMIT_MS),
        maxRetries: 0,
        maxTokens: 16,
      },
      dependencies,
    );

    const response = await provider.chat({
      messages: [
        {
          role: "system",
          content:
            "Eres una prueba de conexión técnica. No expliques nada; responde solo con la palabra OK.",
        },
        { role: "user", content: "Responde únicamente: OK" },
      ],
      maxTokens: 16,
      temperature: 0,
    });

    const message = `Conexión correcta con ${snapshot.row.name} (${response.latencyMs} ms, modelo ${response.model}).`;
    await recordProviderCheck({ ok: true, message }, db);

    return {
      ok: true,
      message,
      latencyMs: response.latencyMs,
      model: response.model,
      sample: response.content.trim().slice(0, 80) || null,
      checkedAt,
    };
  } catch (error) {
    const message = isAIProviderError(error)
      ? friendlyAIErrorMessage(error)
      : "Ocurrió un error inesperado al probar la conexión.";

    await recordProviderCheck({ ok: false, message }, db);

    logger.warn("Prueba de conexión de IA fallida", {
      provider: AI_PROVIDER_KEY,
      code: isAIProviderError(error) ? error.code : "unknown",
    });

    return {
      ok: false,
      code: isAIProviderError(error) ? error.code : "server_error",
      message,
      checkedAt,
    };
  }
}

export { AIProviderError };
