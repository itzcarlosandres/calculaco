import { describe, expect, it } from "vitest";

import {
  buildVerificationMetadata,
  describeSearchConsoleStatus,
  normalizeSearchConsoleSite,
  normalizeVerificationToken,
  SEARCH_CONSOLE_API_REQUIREMENTS,
} from "@/lib/seo/search-console";

describe("Search Console", () => {
  it("declara explícitamente que la API no está configurada", () => {
    const status = describeSearchConsoleStatus({});

    expect(status.state).toBe("not_configured");
    expect(status.apiAccess).toBe("requires_credentials");
    expect(status.requires).toEqual(SEARCH_CONSOLE_API_REQUIREMENTS);
    expect(status.detail).toContain("OAuth 2.0");
    expect(status.detail).toContain("no se muestran datos simulados");
    expect(status.verificationToken).toBeNull();
  });

  it("conserva el token y la propiedad cuando existen", () => {
    const token = "A".repeat(43);
    const status = describeSearchConsoleStatus({
      verificationToken: token,
      siteUrl: "https://calculaco.co/",
    });

    expect(status.verificationToken).toBe(token);
    expect(status.siteUrl).toBe("https://calculaco.co/");
    // Aunque haya verificación, la API sigue sin credenciales.
    expect(status.state).toBe("not_configured");
  });

  it("rechaza tokens con HTML, espacios o longitudes anómalas", () => {
    expect(normalizeVerificationToken("<script>alert(1)</script>")).toBeNull();
    expect(normalizeVerificationToken("token con espacios")).toBeNull();
    expect(normalizeVerificationToken("corto")).toBeNull();
    expect(normalizeVerificationToken("A".repeat(200))).toBeNull();
    expect(normalizeVerificationToken("valid_token-with_16chars")).toBe(
      "valid_token-with_16chars",
    );
  });

  it("valida la propiedad como URL http(s)", () => {
    expect(normalizeSearchConsoleSite("calculaco.co")).toBeNull();
    expect(normalizeSearchConsoleSite("javascript:alert(1)")).toBeNull();
    expect(normalizeSearchConsoleSite("https://calculaco.co")).toBe(
      "https://calculaco.co",
    );
  });

  it("construye la metaetiqueta de verificación solo con token válido", () => {
    expect(buildVerificationMetadata(null)).toEqual({});
    expect(buildVerificationMetadata("token-invalido")).toEqual({});
    expect(buildVerificationMetadata("valid_token-with_16chars")).toEqual({
      verification: { google: "valid_token-with_16chars" },
    });
  });
});
