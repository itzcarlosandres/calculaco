import { expect, test, type Page } from "@playwright/test";

/**
 * Medición **real** de Core Web Vitals en Chromium (build de producción, puerto
 * 3201, base `calculaco_test`).
 *
 * Método: se inyecta un `PerformanceObserver` antes de navegar
 * (`addInitScript`), así se capturan las entradas *buffered* de:
 *  - `largest-contentful-paint` (LCP),
 *  - `layout-shift` (CLS, solo desplazamientos sin entrada reciente del usuario),
 *  - `event` (Event Timing API; base para INP).
 *
 * INP real requiere interacciones de usuario representativas. Aquí se mide el
 * **mayor `duration` de evento** tras interacciones concretas (abrir el selector
 * de tema y escribir en el formulario). Se reporta como aproximación honesta de
 * INP, no como INP de laboratorio perfecto.
 *
 * Los objetivos (LCP < 2500 ms, CLS < 0.1, INP < 200 ms) se contrastan y se
 * registran; **el test no falla si no se alcanzan** (rendimiento no es criterio
 * de bloqueo todavía, y el entorno local no es representativo de producción).
 */

type PerfSnapshot = {
  lcp: number | null;
  lcpElement: string | null;
  cls: number;
  shiftCount: number;
  events: Array<{ name: string; duration: number }>;
  fcp: number | null;
  ttfb: number | null;
  domContentLoaded: number | null;
  load: number | null;
};

const PERF_TARGETS = { lcp: 2500, cls: 0.1, inp: 200 } as const;

/** Script que corre antes de cualquier script de la página. */
function observeVitalsScript(): void {
  type WindowWithPerf = Window & {
    __webVitals?: {
      lcp: number | null;
      lcpElement: string | null;
      cls: number;
      shiftCount: number;
      events: Array<{ name: string; duration: number }>;
    };
  };

  const target = window as WindowWithPerf;
  target.__webVitals = {
    lcp: null,
    lcpElement: null,
    cls: 0,
    shiftCount: 0,
    events: [],
  };

  try {
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1] as
        | (PerformanceEntry & { element?: Element | null })
        | undefined;
      if (!last || !target.__webVitals) return;
      target.__webVitals.lcp = last.startTime;
      target.__webVitals.lcpElement = last.element?.tagName ?? null;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch {
    // Navegador sin soporte: queda null y se reporta como «no medible».
  }

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<
        PerformanceEntry & { value: number; hadRecentInput: boolean }
      >) {
        if (!target.__webVitals) return;
        if (!entry.hadRecentInput) {
          target.__webVitals.cls += entry.value;
          target.__webVitals.shiftCount += 1;
        }
      }
    }).observe({ type: "layout-shift", buffered: true });
  } catch {
    // Sin soporte de layout-shift.
  }

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<
        PerformanceEntry & { duration: number; name: string }
      >) {
        if (!target.__webVitals) return;
        if (!["click", "keydown", "pointerdown", "input"].includes(entry.name)) {
          continue;
        }
        target.__webVitals.events.push({
          name: entry.name,
          duration: entry.duration,
        });
      }
    // `durationThreshold` existe en la Event Timing API pero aún no en los tipos
    // del DOM de esta versión de TypeScript: se declara explícitamente.
    }).observe({
      type: "event",
      buffered: true,
      durationThreshold: 16,
    } as PerformanceObserverInit);
  } catch {
    // Sin soporte de Event Timing.
  }
}

async function collectVitals(page: Page, label: string): Promise<PerfSnapshot> {
  // Deja que LCP/CLS se estabilicen y que la red termine (ISR en frío incluida).
  await page.waitForLoadState("load");
  await page.waitForTimeout(2_000);

  const vitals = await page.evaluate(() => {
    const target = window as unknown as {
      __webVitals?: {
        lcp: number | null;
        lcpElement: string | null;
        cls: number;
        shiftCount: number;
        events: Array<{ name: string; duration: number }>;
      };
    };
    return target.__webVitals ?? null;
  });

  const navigation = await page.evaluate(() => {
    const entry = performance.getEntriesByType(
      "navigation",
    )[0] as PerformanceNavigationTiming | undefined;
    const paintEntries = performance.getEntriesByType("paint");
    const fcp = paintEntries.find((entry) => entry.name === "first-contentful-paint");
    return {
      ttfb: entry ? entry.responseStart : null,
      domContentLoaded: entry ? entry.domContentLoadedEventEnd : null,
      load: entry ? entry.loadEventEnd : null,
      fcp: fcp ? fcp.startTime : null,
    };
  });

  const snapshot: PerfSnapshot = {
    lcp: vitals?.lcp ?? null,
    lcpElement: vitals?.lcpElement ?? null,
    cls: vitals?.cls ?? 0,
    shiftCount: vitals?.shiftCount ?? 0,
    events: vitals?.events ?? [],
    fcp: navigation.fcp,
    ttfb: navigation.ttfb,
    domContentLoaded: navigation.domContentLoaded,
    load: navigation.load,
  };

  report(label, snapshot);
  return snapshot;
}

function ms(value: number | null): string {
  return value === null ? "no medible" : `${Math.round(value)} ms`;
}

function report(label: string, snapshot: PerfSnapshot): void {
  const maxEvent = snapshot.events.reduce((max, event) => Math.max(max, event.duration), 0);
  const inpProxy = snapshot.events.length > 0 ? maxEvent : null;

  const lcpStatus =
    snapshot.lcp === null
      ? "no medible"
      : snapshot.lcp < PERF_TARGETS.lcp
        ? "cumple"
        : "por encima del objetivo";
  const clsStatus =
    snapshot.cls < PERF_TARGETS.cls ? "cumple" : "por encima del objetivo";
  const inpStatus =
    inpProxy === null
      ? "no medible (sin eventos de interacción registrados)"
      : inpProxy < PERF_TARGETS.inp
        ? "cumple"
        : "por encima del objetivo";

  console.log(
    [
      "",
      `[perf] ── ${label} ─────────────────────────────`,
      `[perf] LCP: ${ms(snapshot.lcp)} (${lcpStatus}; objetivo < ${PERF_TARGETS.lcp} ms)` +
        (snapshot.lcpElement ? ` — elemento: <${snapshot.lcpElement.toLowerCase()}>` : ""),
      `[perf] CLS: ${snapshot.cls.toFixed(4)} (${clsStatus}; objetivo < ${PERF_TARGETS.cls})` +
        ` — ${snapshot.shiftCount} desplazamiento(s) sin entrada reciente`,
      `[perf] INP (aprox. Event Timing, máx. duración de evento): ${ms(inpProxy)} (${inpStatus}; objetivo < ${PERF_TARGETS.inp} ms)` +
        (snapshot.events.length > 0
          ? ` — eventos observados: ${snapshot.events.length}`
          : ""),
      `[perf] FCP: ${ms(snapshot.fcp)} · TTFB: ${ms(snapshot.ttfb)} · DCL: ${ms(snapshot.domContentLoaded)} · load: ${ms(snapshot.load)}`,
      `[perf] (medición en Chromium local headless, build de producción, sin throttling de red)`,
      "",
    ].join("\n"),
  );

  test.info().annotations.push({
    type: "rendimiento",
    description:
      `${label}: LCP ${ms(snapshot.lcp)}, CLS ${snapshot.cls.toFixed(4)}, ` +
      `INP-aprox ${ms(inpProxy)}, TTFB ${ms(snapshot.ttfb)}`,
  });
}

test.describe("Rendimiento medido (Core Web Vitals)", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(observeVitalsScript);
  });

  test("home: LCP, CLS e interacción medida con PerformanceObserver", async ({
    page,
  }) => {
    const response = await page.goto("/", { waitUntil: "load" });
    expect(response?.status()).toBe(200);

    // Interacción real para poder observar Event Timing (aproximación de INP).
    const themeButton = page
      .getByRole("button", { name: "Cambiar tema de color" })
      .first();
    await themeButton.click();
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    const snapshot = await collectVitals(page, "home (/)");

    // No se falla por rendimiento; solo se exige que la medición sea real.
    expect(snapshot.lcp === null || snapshot.lcp > 0).toBe(true);
    expect(snapshot.cls).toBeGreaterThanOrEqual(0);
  });

  test("calculadora de IVA: LCP, CLS e interacción con el formulario", async ({
    page,
  }) => {
    const response = await page.goto("/calculadoras/tributaria/iva", {
      waitUntil: "load",
    });
    expect(response?.status()).toBe(200);

    // Espera el resultado inicial (Server Action) y luego interactúa.
    await expect(
      page.locator('section[aria-labelledby="resultado-titulo"]'),
    ).toBeVisible({ timeout: 20_000 });
    await page.locator("input#field-monto").fill("200000");
    await page.waitForTimeout(1_000);

    const snapshot = await collectVitals(page, "calculadora (/calculadoras/tributaria/iva)");

    expect(snapshot.lcp === null || snapshot.lcp > 0).toBe(true);
    expect(snapshot.cls).toBeGreaterThanOrEqual(0);
  });
});
