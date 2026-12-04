import "./test-env";

import type { AIProvider, PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { decryptSecret, encryptSecret } from "@/lib/crypto";
import {
  clearProviderApiKey,
  getProviderSnapshot,
  maskKey,
  saveProviderSettings,
  testConnection,
  toProviderAdminView,
} from "@/lib/ai/settings";

/**
 * Pruebas de configuración del proveedor: enmascarado, cifrado en reposo y
 * prueba de conexión. No se toca la red real: `fetchImpl` se inyecta.
 */

function makeRow(overrides: Partial<AIProvider> = {}): AIProvider {
  return {
    id: "provider-1",
    key: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-chat",
    apiKeyEncrypted: null,
    apiKeyLast4: null,
    temperature: null,
    maxTokens: 2048,
    timeoutMs: 60_000,
    maxRetries: 2,
    isEnabled: false,
    dailyBudgetUsd: null,
    monthlyBudgetUsd: null,
    lastCheckAt: null,
    lastCheckOk: null,
    lastCheckMessage: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

type UpdateArgs = {
  where: { key?: string; id?: string };
  data: Record<string, unknown>;
};

type UpsertArgs = {
  where: { key: string };
  create: Record<string, unknown>;
  update: Record<string, unknown>;
};

function fakeDb(initial: AIProvider | null) {
  let row = initial;
  const updates: Record<string, unknown>[] = [];

  const delegate = {
    findUnique: async ({ where }: { where: { key?: string; id?: string } }) => {
      if (!row) return null;
      if (where.key) return row.key === where.key ? row : null;
      return row.id === where.id ? row : null;
    },
    update: async ({ where, data }: UpdateArgs) => {
      if (!row) throw new Error("Proveedor no encontrado");
      if (where.key && row.key !== where.key) throw new Error("Proveedor no encontrado");
      updates.push(data);
      row = { ...row, ...data } as AIProvider;
      return row;
    },
    upsert: async ({ create, update }: UpsertArgs) => {
      updates.push(update);
      row = row
        ? ({ ...row, ...update } as AIProvider)
        : ({
            ...create,
            id: "provider-1",
            createdAt: new Date(),
            updatedAt: new Date(),
          } as unknown as AIProvider);
      return row;
    },
  };

  return {
    aIProvider: delegate,
    updates,
    current: () => row,
  };
}

function asClient(db: ReturnType<typeof fakeDb>): PrismaClient {
  return db as unknown as PrismaClient;
}

const BASE_SETTINGS = {
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-chat",
  temperature: 0.5,
  maxTokens: 1024,
  timeoutMs: 30_000,
  maxRetries: 1,
  isEnabled: true,
  dailyBudgetUsd: 2,
  monthlyBudgetUsd: 20,
};

describe("maskKey", () => {
  it("muestra solo los últimos cuatro caracteres", () => {
    expect(maskKey("1234")).toBe("****1234");
    expect(maskKey(" abcd ")).toBe("****abcd");
    expect(maskKey("ab")).toBe("****ab");
  });

  it("devuelve null si no hay clave", () => {
    expect(maskKey(null)).toBeNull();
    expect(maskKey("")).toBeNull();
    expect(maskKey("   ")).toBeNull();
  });
});

describe("getProviderSnapshot", () => {
  it("informa no configurada cuando no hay API key", async () => {
    const db = fakeDb(makeRow());
    const snapshot = await getProviderSnapshot(asClient(db));

    expect(snapshot.configured).toBe(false);
    expect(snapshot.issue).toBe("no-key");
    expect(snapshot.apiKey).toBeNull();
  });

  it("no expone la clave al construir la vista del panel", async () => {
    const row = makeRow({
      apiKeyEncrypted: encryptSecret("sk-live-1234"),
      apiKeyLast4: "1234",
      isEnabled: true,
    });
    const db = fakeDb(row);
    const snapshot = await getProviderSnapshot(asClient(db));

    expect(snapshot.configured).toBe(true);
    expect(snapshot.apiKey).toBe("sk-live-1234");

    const view = toProviderAdminView(row, snapshot);
    expect(view.apiKeyMasked).toBe("****1234");
    expect(JSON.stringify(view)).not.toContain("sk-live-1234");
    expect(JSON.stringify(view)).not.toContain(row.apiKeyEncrypted);
  });

  it("distingue deshabilitada y clave ilegible", async () => {
    const disabled = fakeDb(
      makeRow({
        apiKeyEncrypted: encryptSecret("sk-live-1234"),
        apiKeyLast4: "1234",
        isEnabled: false,
      }),
    );
    await expect(getProviderSnapshot(asClient(disabled))).resolves.toMatchObject({
      configured: false,
      issue: "disabled",
    });

    const broken = fakeDb(makeRow({ apiKeyEncrypted: "v1.no.es.valido" }));
    await expect(getProviderSnapshot(asClient(broken))).resolves.toMatchObject({
      configured: false,
      issue: "unreadable-key",
    });
  });
});

describe("testConnection", () => {
  it("sin API key no llama a la red y registra el estado", async () => {
    const db = fakeDb(makeRow());
    const fetchImpl = vi.fn();

    const result = await testConnection({
      db: asClient(db),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("not_configured");
    expect(result.message).toContain("Sin API key");
    expect(fetchImpl).not.toHaveBeenCalled();

    const recorded = db.updates.find((update) => "lastCheckOk" in update);
    expect(recorded?.lastCheckOk).toBe(false);
    expect(String(recorded?.lastCheckMessage)).toContain("Sin API key");
  });

  it("hace una llamada mínima real y registra éxito", async () => {
    const db = fakeDb(
      makeRow({
        apiKeyEncrypted: encryptSecret("sk-live-1234"),
        apiKeyLast4: "1234",
        isEnabled: true,
      }),
    );

    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          model: "deepseek-chat",
          choices: [
            { message: { role: "assistant", content: "OK" }, finish_reason: "stop" },
          ],
          usage: { prompt_tokens: 5, completion_tokens: 1, total_tokens: 6 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const result = await testConnection({
      db: asClient(db),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      sleep: async () => {},
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.model).toBe("deepseek-chat");
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const url = String(fetchImpl.mock.calls[0]?.[0] ?? "");
    expect(url).toContain("/chat/completions");

    const recorded = db.updates.find((update) => "lastCheckOk" in update);
    expect(recorded?.lastCheckOk).toBe(true);
  });

  it("propaga unauthorized sin exponer la clave", async () => {
    const db = fakeDb(
      makeRow({
        apiKeyEncrypted: encryptSecret("sk-live-1234"),
        apiKeyLast4: "1234",
        isEnabled: true,
      }),
    );

    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: "invalid key" } }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );

    const result = await testConnection({
      db: asClient(db),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      sleep: async () => {},
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("unauthorized");
    expect(result.message).not.toContain("sk-live-1234");

    const recorded = db.updates.find((update) => "lastCheckOk" in update);
    expect(recorded?.lastCheckOk).toBe(false);
  });
});

describe("saveProviderSettings", () => {
  it("cifra la API key y guarda solo el fingerprint", async () => {
    const db = fakeDb(null);
    const row = await saveProviderSettings(
      { ...BASE_SETTINGS, apiKey: "sk-live-1234" },
      asClient(db),
    );

    expect(row.apiKeyEncrypted).toMatch(/^v1\./);
    expect(row.apiKeyLast4).toBe("1234");
    expect(row.isEnabled).toBe(true);
    expect(decryptSecret(row.apiKeyEncrypted ?? "")).toBe("sk-live-1234");

    const persisted = db.current();
    expect(JSON.stringify(persisted)).not.toContain("sk-live-1234");
  });

  it("conserva la clave existente si el campo llega vacío", async () => {
    const encrypted = encryptSecret("sk-old-9999");
    const db = fakeDb(makeRow({ apiKeyEncrypted: encrypted, apiKeyLast4: "9999" }));

    const row = await saveProviderSettings(
      { ...BASE_SETTINGS, apiKey: "" },
      asClient(db),
    );

    expect(row.apiKeyEncrypted).toBe(encrypted);
    expect(row.apiKeyLast4).toBe("9999");
  });

  it("rechaza una URL base inválida", async () => {
    const db = fakeDb(makeRow());
    await expect(
      saveProviderSettings(
        { ...BASE_SETTINGS, baseUrl: "no-es-url", apiKey: "" },
        asClient(db),
      ),
    ).rejects.toThrow(/URL base/);
  });

  it("limpiar la clave deshabilita el proveedor", async () => {
    const db = fakeDb(
      makeRow({
        apiKeyEncrypted: encryptSecret("sk-live-1234"),
        apiKeyLast4: "1234",
        isEnabled: true,
      }),
    );

    const row = await clearProviderApiKey(asClient(db));
    expect(row?.apiKeyEncrypted).toBeNull();
    expect(row?.apiKeyLast4).toBeNull();
    expect(row?.isEnabled).toBe(false);
  });
});
