import { describe, expect, it } from "vitest";

import {
  buildStoredFilename,
  extensionForMime,
  isAllowedUploadMime,
  isImageMime,
  isServableMime,
  isWithinSizeLimit,
  MAX_UPLOAD_BYTES,
  sanitizeOriginalName,
} from "@/features/admin/media/lib/mime";
import {
  isInsideRoot,
  isSafeRelativePath,
  mediaUrlFor,
  resolveInsideRoot,
} from "@/features/admin/media/lib/paths";
import {
  IMMUTABLE_CACHE_CONTROL,
  isRejectedWidthParam,
  parseWidthParam,
} from "@/features/admin/media/lib/serve";

describe("allowlist de MIME", () => {
  it("admite los tipos declarados", () => {
    for (const mime of [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/avif",
      "image/gif",
      "application/pdf",
    ]) {
      expect(isAllowedUploadMime(mime)).toBe(true);
    }
  });

  it("rechaza ejecutables, SVG y tipos desconocidos", () => {
    for (const mime of [
      "image/svg+xml",
      "application/x-msdownload",
      "application/octet-stream",
      "text/html",
      "",
      null,
      undefined,
    ]) {
      expect(isAllowedUploadMime(mime)).toBe(false);
    }
  });

  it("asigna extensión canónica", () => {
    expect(extensionForMime("image/jpeg")).toBe("jpg");
    expect(extensionForMime("application/pdf")).toBe("pdf");
    expect(extensionForMime("image/svg+xml")).toBeNull();
  });

  it("solo sirve tipos de la allowlist", () => {
    expect(isServableMime("image/webp")).toBe(true);
    expect(isServableMime("application/pdf")).toBe(true);
    expect(isServableMime("text/javascript")).toBe(false);
  });

  it("distingue imágenes", () => {
    expect(isImageMime("image/png")).toBe(true);
    expect(isImageMime("application/pdf")).toBe(false);
    expect(isImageMime(null)).toBe(false);
  });

  it("aplica el límite de 10 MB", () => {
    expect(MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
    expect(isWithinSizeLimit(1024)).toBe(true);
    expect(isWithinSizeLimit(MAX_UPLOAD_BYTES)).toBe(true);
    expect(isWithinSizeLimit(MAX_UPLOAD_BYTES + 1)).toBe(false);
    expect(isWithinSizeLimit(0)).toBe(false);
    expect(isWithinSizeLimit(-5)).toBe(false);
    expect(isWithinSizeLimit(Number.NaN)).toBe(false);
  });

  it("limpia el nombre original", () => {
    expect(sanitizeOriginalName("C:\\docs\\foto final.png")).toBe("foto final.png");
    expect(sanitizeOriginalName("a<b>c:d.png")).toBe("a-b-c-d.png");
    expect(sanitizeOriginalName("   ")).toBe("archivo");
    expect(sanitizeOriginalName("x".repeat(500)).length).toBe(160);
  });

  it("construye un nombre físico seguro", () => {
    expect(buildStoredFilename("AbC123", "PNG")).toBe("abc123.png");
  });
});

describe("rutas de almacenamiento", () => {
  const root = "C:\\MAMP\\htdocs\\calculaco\\storage\\media";

  it("acepta rutas relativas normales", () => {
    expect(isSafeRelativePath("2026/12/abc.png")).toBe(true);
    expect(isSafeRelativePath("archivo.png")).toBe(true);
  });

  it("rechaza traversal y rutas absolutas", () => {
    expect(isSafeRelativePath("../secreto.png")).toBe(false);
    expect(isSafeRelativePath("2026/../../secreto.png")).toBe(false);
    expect(isSafeRelativePath("/etc/passwd")).toBe(false);
    expect(isSafeRelativePath("C:/Windows/win.ini")).toBe(false);
    expect(isSafeRelativePath("2026\\12\\abc.png")).toBe(false);
    expect(isSafeRelativePath("2026//abc.png")).toBe(false);
    expect(isSafeRelativePath(".oculto.png")).toBe(false);
    expect(isSafeRelativePath("archivo\u0000.png")).toBe(false);
    expect(isSafeRelativePath("")).toBe(false);
  });

  it("resuelve dentro de la raíz", () => {
    const resolved = resolveInsideRoot(root, "2026/12/abc.png");
    expect(resolved).not.toBeNull();
    expect(resolved?.endsWith("storage\\media\\2026\\12\\abc.png")).toBe(true);
  });

  it("no resuelve rutas fuera de la raíz", () => {
    expect(resolveInsideRoot(root, "../fuera.png")).toBeNull();
    expect(resolveInsideRoot(root, "2026/../../fuera.png")).toBeNull();
  });

  it("comprueba contención de rutas", () => {
    expect(isInsideRoot("C:\\media", "C:\\media\\2026\\a.png")).toBe(true);
    expect(isInsideRoot("C:\\media", "C:\\otro\\a.png")).toBe(false);
    expect(isInsideRoot("C:\\media", "C:\\media-otra\\a.png")).toBe(false);
  });

  it("construye URLs codificadas", () => {
    expect(mediaUrlFor("2026/12/abc.png")).toBe("/api/media/2026/12/abc.png");
    expect(mediaUrlFor("2026/12/abc.png", 640)).toBe(
      "/api/media/2026/12/abc.png?w=640",
    );
    expect(mediaUrlFor("2026/12/foto con espacios.png")).toBe(
      "/api/media/2026/12/foto%20con%20espacios.png",
    );
  });
});

describe("parámetros de servido", () => {
  it("acepta solo anchos de la allowlist", () => {
    expect(parseWidthParam("320")).toBe(320);
    expect(parseWidthParam("1920")).toBe(1920);
    expect(parseWidthParam("500")).toBeNull();
    expect(parseWidthParam("0")).toBeNull();
    expect(parseWidthParam("-640")).toBeNull();
    expect(parseWidthParam("640.5")).toBeNull();
    expect(parseWidthParam("abc")).toBeNull();
    expect(parseWidthParam(null)).toBeNull();
  });

  it("distingue un ancho inválido de uno ausente", () => {
    expect(isRejectedWidthParam("9999")).toBe(true);
    expect(isRejectedWidthParam(null)).toBe(false);
    expect(isRejectedWidthParam("640")).toBe(false);
  });

  it("declara caché inmutable", () => {
    expect(IMMUTABLE_CACHE_CONTROL).toContain("immutable");
    expect(IMMUTABLE_CACHE_CONTROL).toContain("max-age=31536000");
  });
});
