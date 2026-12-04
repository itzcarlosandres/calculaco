import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  RATE_LIMITS,
  rateLimit,
  resetAllRateLimits,
  resetRateLimit,
} from "@/lib/rate-limit";

/**
 * Limitador de tasa en memoria (ventana deslizante).
 * Se controla el reloj con temporizadores falsos: sin esperas reales.
 */
describe("rateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(0));
    resetAllRateLimits();
  });

  afterEach(() => {
    resetAllRateLimits();
    vi.useRealTimers();
  });

  it("permite hasta el límite y bloquea el siguiente evento", () => {
    const options = { limit: 3, windowMs: 60_000 };

    expect(rateLimit("clave", options)).toMatchObject({
      ok: true,
      remaining: 2,
    });
    expect(rateLimit("clave", options)).toMatchObject({
      ok: true,
      remaining: 1,
    });
    expect(rateLimit("clave", options)).toMatchObject({
      ok: true,
      remaining: 0,
    });

    const blocked = rateLimit("clave", options);
    expect(blocked.ok).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterMs).toBe(60_000);
  });

  it("libera el cubo al pasar la ventana", () => {
    const options = { limit: 1, windowMs: 1_000 };

    expect(rateLimit("ventana", options).ok).toBe(true);
    expect(rateLimit("ventana", options).ok).toBe(false);

    vi.setSystemTime(new Date(1_000));
    expect(rateLimit("ventana", options).ok).toBe(true);
  });

  it("aísla los cubos por clave", () => {
    const options = { limit: 1, windowMs: 60_000 };

    expect(rateLimit("usuario-a", options).ok).toBe(true);
    expect(rateLimit("usuario-b", options).ok).toBe(true);
    expect(rateLimit("usuario-a", options).ok).toBe(false);
  });

  it("retryAfterMs refleja el tiempo restante real", () => {
    const options = { limit: 1, windowMs: 10_000 };

    expect(rateLimit("retry", options).ok).toBe(true);
    vi.setSystemTime(new Date(4_000));

    const blocked = rateLimit("retry", options);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBe(6_000);
  });

  it("resetRateLimit y resetAllRateLimits liberan cubos", () => {
    const options = { limit: 1, windowMs: 60_000 };

    expect(rateLimit("uno", options).ok).toBe(true);
    resetRateLimit("uno");
    expect(rateLimit("uno", options).ok).toBe(true);

    expect(rateLimit("dos", options).ok).toBe(true);
    resetAllRateLimits();
    expect(rateLimit("dos", options).ok).toBe(true);
  });

  it("expone los presets esperados de la aplicación", () => {
    expect(RATE_LIMITS.login).toEqual({ limit: 8, windowMs: 15 * 60 * 1000 });
    expect(RATE_LIMITS.twoFactor.limit).toBe(6);
    expect(RATE_LIMITS.passwordReset.limit).toBe(5);
    expect(RATE_LIMITS.passwordReset.windowMs).toBe(60 * 60 * 1000);
  });
});
