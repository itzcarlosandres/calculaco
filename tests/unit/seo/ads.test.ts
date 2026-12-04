import { describe, expect, it } from "vitest";

import {
  isPlacementEligible,
  minHeightForFormat,
  normalizeAdsTxtContent,
  normalizePublisherId,
} from "@/features/ads/config";
import {
  CONSENT_COOKIE_NAME,
  parseConsentCookie,
  readConsentCookie,
} from "@/features/ads/consent";

const placement = {
  isActive: true,
  showOnHome: true,
  showOnCalculators: true,
  showOnArticles: false,
  categoryIds: null as unknown,
  excludedPaths: null as unknown,
};

describe("configuración de publicidad", () => {
  it("valida el publisher ID de AdSense", () => {
    expect(normalizePublisherId("ca-pub-1234567890123456")).toBe(
      "ca-pub-1234567890123456",
    );
    expect(normalizePublisherId(" ca-pub-1234567890123456 ")).toBe(
      "ca-pub-1234567890123456",
    );
    expect(normalizePublisherId("pub-123")).toBeNull();
    expect(normalizePublisherId("ca-pub-123")).toBeNull();
    expect(normalizePublisherId(null)).toBeNull();
  });

  it("normaliza ads.txt sin inventar registros ni permitir HTML", () => {
    expect(normalizeAdsTxtContent("")).toBe("");
    expect(normalizeAdsTxtContent(null)).toBe("");

    const content = [
      "# Comentario",
      "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0",
      "",
      "<script>alert(1)</script>",
    ].join("\r\n");

    expect(normalizeAdsTxtContent(content)).toBe(
      [
        "# Comentario",
        "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0",
      ].join("\n"),
    );
  });

  it("aplica las banderas por tipo de página", () => {
    expect(
      isPlacementEligible({
        placement,
        context: "calculators",
        path: "/calculadoras/laboral/prima",
      }),
    ).toBe(true);
    expect(
      isPlacementEligible({
        placement,
        context: "articles",
        path: "/blog/x",
      }),
    ).toBe(false);
  });

  it("respeta exclusiones de ruta y de categoría", () => {
    expect(
      isPlacementEligible({
        placement: { ...placement, excludedPaths: ["/calculadoras/privacidad"] },
        context: "calculators",
        path: "/calculadoras/privacidad/x",
      }),
    ).toBe(false);

    expect(
      isPlacementEligible({
        placement: { ...placement, categoryIds: ["cat-1"] },
        context: "calculators",
        path: "/calculadoras/laboral/x",
        categoryId: "cat-2",
      }),
    ).toBe(false);

    expect(
      isPlacementEligible({
        placement: { ...placement, categoryIds: ["cat-1"] },
        context: "calculators",
        path: "/calculadoras/laboral/x",
        categoryId: "cat-1",
      }),
    ).toBe(true);
  });

  it("una ubicación inactiva nunca aplica", () => {
    expect(
      isPlacementEligible({
        placement: { ...placement, isActive: false },
        context: "home",
        path: "/",
      }),
    ).toBe(false);
  });

  it("reserva alto por formato", () => {
    expect(minHeightForFormat("vertical")).toBeGreaterThan(0);
    expect(minHeightForFormat("horizontal")).toBe(90);
    expect(minHeightForFormat("auto")).toBe(280);
    expect(minHeightForFormat("desconocido")).toBe(280);
  });
});

describe("consentimiento", () => {
  it("interpreta la cookie accepted/rejected", () => {
    expect(parseConsentCookie("accepted")).toEqual({
      decision: "accepted",
      ads: true,
      analytics: true,
    });
    expect(parseConsentCookie("rejected")).toEqual({
      decision: "rejected",
      ads: false,
      analytics: false,
    });
    expect(parseConsentCookie("otra-cosa")).toEqual({
      decision: null,
      ads: false,
      analytics: false,
    });
  });

  it("lee la cookie desde la cabecera Cookie", () => {
    expect(
      readConsentCookie(`foo=1; ${CONSENT_COOKIE_NAME}=accepted; bar=2`),
    ).toMatchObject({ decision: "accepted", ads: true });
    expect(readConsentCookie("foo=1")).toMatchObject({ decision: null });
    expect(readConsentCookie(null)).toMatchObject({ decision: null });
  });

  it("sin decisión no hay consentimiento (opt-in)", () => {
    expect(readConsentCookie(undefined)).toMatchObject({
      decision: null,
      ads: false,
      analytics: false,
    });
  });
});
