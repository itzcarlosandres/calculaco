import { expect, test } from "@playwright/test";

import { e2eEnv } from "./env";
import { loginWithCredentials } from "./helpers";

/**
 * Cabeceras de seguridad y endpoint de salud.
 *
 * Se comprueban sobre las respuestas reales del servidor de producción
 * (`proxy.ts` aplica las cabeceras): sitio público, panel con CSP de nonce y
 * `/api/health`.
 */

test.describe("Cabeceras de seguridad", () => {
  test("la home envía las cabeceras de endurecimiento", async ({ request }) => {
    const response = await request.get("/");
    expect(response.status()).toBe(200);

    const headers = response.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["permissions-policy"]).toBeTruthy();
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["permissions-policy"]).toContain("geolocation=()");

    // CSP del sitio público: restrictiva, sin nonce (páginas ISR/estáticas).
    const csp = headers["content-security-policy"];
    expect(csp).toBeTruthy();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");

    // HSTS solo se emite en producción; el servidor e2e corre con NODE_ENV=production.
    expect(headers["strict-transport-security"]).toContain("max-age=");
  });

  test("/admin usa CSP con nonce por petición y cabeceras estrictas", async ({
    page,
  }) => {
    await loginWithCredentials(page, e2eEnv.adminEmail, e2eEnv.adminPassword);

    const response = await page.goto("/admin", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    const headers = response?.headers() ?? {};
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-robots-tag"]).toContain("noindex");

    const csp = headers["content-security-policy"] ?? "";
    expect(csp).toContain("script-src");
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("frame-src 'none'");

    // El nonce de la cabecera debe coincidir con el de los scripts inyectados:
    // así no es un CSP decorativo sino el que realmente autoriza la hidratación.
    const nonceMatch = csp.match(/'nonce-([A-Za-z0-9+/=]+)'/);
    expect(nonceMatch, "la CSP de /admin debe incluir un nonce").toBeTruthy();
    const nonce = nonceMatch?.[1];

    // El navegador oculta el atributo de contenido `nonce` (getAttribute
    // devuelve ""), así que el valor real se lee con la propiedad IDL.
    const scriptNonces = await page.evaluate(() =>
      Array.from(document.querySelectorAll("script"))
        .map((script) => (script as HTMLScriptElement).nonce)
        .filter((value): value is string => typeof value === "string" && value.length > 0),
    );
    expect(scriptNonces.length).toBeGreaterThan(0);
    expect(scriptNonces).toContain(nonce);

    // Dos peticiones seguidas no reutilizan el nonce (es por request).
    const second = await page.goto("/admin", { waitUntil: "domcontentloaded" });
    const secondCsp = second?.headers()["content-security-policy"] ?? "";
    const secondNonce = secondCsp.match(/'nonce-([A-Za-z0-9+/=]+)'/)?.[1];
    expect(secondNonce).toBeTruthy();
    expect(secondNonce).not.toBe(nonce);
  });

  test("/api/health responde 200 con JSON de estado real", async ({
    request,
  }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    expect(response.headers()["cache-control"]).toBe("no-store");
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");

    const body = (await response.json()) as {
      status: string;
      service: string;
      database: string;
      worker: string;
      latencyMs: number;
      timestamp: string;
    };

    expect(body.status).toBe("ok");
    expect(body.service).toBe("calculaco-web");
    expect(body.database).toBe("ok");
    // El worker no se ejecuta durante los tests e2e: el health lo reporta así,
    // sin inventar un estado saludable.
    expect(typeof body.worker).toBe("string");
    expect(Number.isFinite(body.latencyMs)).toBe(true);
    expect(new Date(body.timestamp).toString()).not.toBe("Invalid Date");
  });
});
