import "./test-env";

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  computeBackoffDelayMs,
  createDeepSeekProvider,
} from "@/lib/ai/deepseek";
import { AIProviderError } from "@/lib/ai/provider";

/**
 * Pruebas del adaptador real contra un servidor HTTP local (`node:http`).
 *
 * No se llama a DeepSeek ni se usa una API key real: el servidor simula éxito,
 * 401, 429 con reintento, timeout, 5xx y JSON inválido. También se comprueba que
 * la clave no aparezca en los logs.
 */

type Handler = (
  request: IncomingMessage,
  response: ServerResponse,
  body: string,
) => void;

let handler: Handler = () => {
  throw new Error("Handler no configurado");
};
let server: Server;
let baseUrl = "";
let requests: Array<{ url: string; authorization: string; body: string }> = [];

function jsonResponse(
  response: ServerResponse,
  status: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  response.writeHead(status, {
    "content-type": "application/json",
    ...extraHeaders,
  });
  response.end(JSON.stringify(payload));
}

function okCompletion(content = "Hola") {
  return {
    id: "chatcmpl-test",
    model: "deepseek-chat",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 },
  };
}

beforeAll(async () => {
  server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(Buffer.from(chunk as Uint8Array));
    }
    const body = Buffer.concat(chunks).toString("utf8");

    requests.push({
      url: request.url ?? "",
      authorization: String(request.headers.authorization ?? ""),
      body,
    });

    handler(request, response, body);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

beforeEach(() => {
  requests = [];
});

function buildProvider(options: {
  maxRetries?: number;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
} = {}) {
  return createDeepSeekProvider(
    {
      apiKey: "sk-test-secret-no-real",
      baseUrl,
      model: "deepseek-chat",
      temperature: 0.2,
      maxTokens: 256,
      timeoutMs: options.timeoutMs ?? 2_000,
      maxRetries: options.maxRetries ?? 0,
    },
    {
      sleep: options.sleep ?? (async () => {}),
      random: () => 0,
    },
  );
}

describe("DeepSeekProvider", () => {
  it("envía una petición válida y parsea contenido y usage", async () => {
    handler = (_request, response) => jsonResponse(response, 200, okCompletion());

    const provider = buildProvider();
    const result = await provider.chat({
      messages: [{ role: "user", content: "Hola" }],
    });

    expect(result.content).toBe("Hola");
    expect(result.model).toBe("deepseek-chat");
    expect(result.finishReason).toBe("stop");
    expect(result.usage).toEqual({
      promptTokens: 12,
      completionTokens: 3,
      totalTokens: 15,
    });
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);

    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe("/chat/completions");
    expect(requests[0]?.authorization).toBe("Bearer sk-test-secret-no-real");

    const payload = JSON.parse(requests[0]?.body ?? "{}") as {
      model?: string;
      stream?: boolean;
      messages?: Array<{ role: string; content: string }>;
      max_tokens?: number;
    };
    expect(payload.model).toBe("deepseek-chat");
    expect(payload.stream).toBe(false);
    expect(payload.max_tokens).toBe(256);
    expect(payload.messages?.[0]).toEqual({ role: "user", content: "Hola" });
  });

  it("no reintenta un 401 y devuelve unauthorized", async () => {
    handler = (_request, response) =>
      jsonResponse(response, 401, { error: { message: "invalid key" } });

    const provider = buildProvider({ maxRetries: 3 });

    await expect(
      provider.chat({ messages: [{ role: "user", content: "Hola" }] }),
    ).rejects.toMatchObject({
      name: "AIProviderError",
      code: "unauthorized",
      retryable: false,
      status: 401,
    });

    expect(requests).toHaveLength(1);
  });

  it("reintenta un 429 y termina con éxito", async () => {
    let count = 0;
    handler = (_request, response) => {
      count += 1;
      if (count === 1) {
        jsonResponse(response, 429, { error: { message: "rate limit" } }, {
          "retry-after": "0",
        });
        return;
      }
      jsonResponse(response, 200, okCompletion("Segundo intento"));
    };

    const delays: number[] = [];
    const provider = buildProvider({
      maxRetries: 1,
      sleep: async (ms) => {
        delays.push(ms);
      },
    });

    const result = await provider.chat({
      messages: [{ role: "user", content: "Hola" }],
    });

    expect(result.content).toBe("Segundo intento");
    expect(requests).toHaveLength(2);
    expect(delays).toHaveLength(1);
    expect(delays[0]).toBeGreaterThan(0);
  });

  it("mapea el timeout a un error retryable", async () => {
    handler = (_request, response) => {
      setTimeout(() => {
        if (!response.destroyed && !response.writableEnded) {
          jsonResponse(response, 200, okCompletion());
        }
      }, 300);
    };

    const provider = buildProvider({ timeoutMs: 40, maxRetries: 0 });

    await expect(
      provider.chat({ messages: [{ role: "user", content: "Hola" }] }),
    ).rejects.toMatchObject({
      name: "AIProviderError",
      code: "timeout",
      retryable: true,
    });

    expect(requests).toHaveLength(1);
  });

  it("rechaza un JSON inválido sin reintentar", async () => {
    handler = (_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end("esto no es json");
    };

    const provider = buildProvider({ maxRetries: 2 });

    await expect(
      provider.chat({ messages: [{ role: "user", content: "Hola" }] }),
    ).rejects.toMatchObject({
      name: "AIProviderError",
      code: "invalid_response",
      retryable: false,
    });

    expect(requests).toHaveLength(1);
  });

  it("rechaza una respuesta sin contenido de texto", async () => {
    handler = (_request, response) =>
      jsonResponse(response, 200, {
        model: "deepseek-chat",
        choices: [{ message: { role: "assistant", content: "   " } }],
      });

    const provider = buildProvider({ maxRetries: 0 });

    await expect(
      provider.chat({ messages: [{ role: "user", content: "Hola" }] }),
    ).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("agota los reintentos en un 5xx y devuelve server_error", async () => {
    handler = (_request, response) =>
      jsonResponse(response, 503, { error: { message: "unavailable" } });

    const delayCount = vi.fn(async () => {});
    const provider = buildProvider({ maxRetries: 2, sleep: delayCount });

    await expect(
      provider.chat({ messages: [{ role: "user", content: "Hola" }] }),
    ).rejects.toMatchObject({
      name: "AIProviderError",
      code: "server_error",
      retryable: true,
      status: 503,
    });

    expect(requests).toHaveLength(3);
    expect(delayCount).toHaveBeenCalledTimes(2);
  });

  it("nunca registra la API key en los logs", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      handler = (_request, response) => jsonResponse(response, 200, okCompletion());
      await buildProvider().chat({ messages: [{ role: "user", content: "Hola" }] });

      handler = (_request, response) => jsonResponse(response, 401, {});
      await expect(
        buildProvider().chat({ messages: [{ role: "user", content: "Hola" }] }),
      ).rejects.toBeInstanceOf(AIProviderError);

      const logged = [...infoSpy.mock.calls, ...warnSpy.mock.calls, ...errorSpy.mock.calls]
        .flat()
        .map((value) => String(value))
        .join("\n");

      expect(logged).not.toContain("sk-test-secret-no-real");
      expect(logged).not.toContain("Hola");
      expect(logged.length).toBeGreaterThan(0);
    } finally {
      infoSpy.mockRestore();
      warnSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("exige una API key no vacía", () => {
    expect(() =>
      createDeepSeekProvider({
        apiKey: "   ",
        baseUrl,
        model: "deepseek-chat",
        maxTokens: 128,
        timeoutMs: 1000,
        maxRetries: 0,
      }),
    ).toThrowError(AIProviderError);
  });
});

describe("computeBackoffDelayMs", () => {
  it("crece exponencialmente con jitter acotado", () => {
    expect(
      computeBackoffDelayMs({ attempt: 0, random: () => 0 }),
    ).toBe(500);
    expect(
      computeBackoffDelayMs({ attempt: 1, random: () => 0 }),
    ).toBe(1_000);
    expect(
      computeBackoffDelayMs({ attempt: 3, random: () => 0 }),
    ).toBe(4_000);
  });

  it("respeta Retry-After y lo acota", () => {
    expect(
      computeBackoffDelayMs({ attempt: 0, retryAfterMs: 10_000, random: () => 0 }),
    ).toBe(10_000);
    expect(
      computeBackoffDelayMs({ attempt: 0, retryAfterMs: 999_999, random: () => 0 }),
    ).toBe(30_000);
  });
});
