import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_COOKIE_NAMES } from "@/lib/auth/constants";
import { findRedirectForPath } from "@/lib/seo/redirects.server";

/**
 * `proxy.ts` (Next.js 16: reemplaza a `middleware.ts`).
 *
 * Responsabilidades:
 * 0. **Redirecciones administrables** de la tabla `Redirect` (301/302). Se
 *    aplican solo a `GET`/`HEAD` y nunca sobre rutas reservadas (`/admin`,
 *    `/api`, autenticación, búsqueda, `/_next`…). La lectura está cacheada en
 *    memoria; si PostgreSQL falla, el sitio continúa sin redirecciones.
 * 1. **Cabeceras de seguridad** en todas las respuestas HTML/API:
 *    `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`,
 *    `Permissions-Policy`, HSTS (solo producción) y CSP.
 * 2. **CSP por zona**:
 *    - `/admin/*`: CSP estricta con **nonce** por request (scripts con
 *      `'nonce-…'` + `'strict-dynamic'`). Las páginas del panel leen la sesión y
 *      la base de datos en cada request, por lo que ya son dinámicas; Next.js
 *      inyecta el nonce automáticamente al detectarlo en la cabecera
 *      `Content-Security-Policy` de la petición (guía local
 *      `app/guides/content-security-policy.md`).
 *    - Resto del sitio: política **sin nonce** (para no forzar renderizado
 *      dinámico en un sitio mayoritariamente estático/ISR). Es restrictiva pero
 *      permite los scripts inline que Next.js emite para la hidratación.
 * 3. **Protección optimista** de `/admin` y `/api/admin`: sin cookie de sesión
 *    se responde `307` hacia `/login?next=<ruta>`. Esto es solo el primer
 *    filtro; la verificación fuerte (fila `Session` válida, no revocada, 2FA
 *    verificado y permiso concreto) la hacen el layout del panel y
 *    `requirePermission`/`assertPermission`.
 * 4. Propaga `x-pathname` para que los guards del servidor puedan construir el
 *    parámetro `next` sin duplicar la lógica de rutas.
 *
 * Punto de extensión publicitario/analítica (lo usa la tarea de SEO/AdSense):
 * `buildPublicContentSecurityPolicy()` agrega los orígenes de Google Tag
 * Manager/GA4 y AdSense cuando `GA4_MEASUREMENT_ID` está definido y/o
 * `ADSENSE_ENABLED=true`. No se activa nada por defecto.
 */

const isProduction = process.env.NODE_ENV === "production";
const isDevelopment = process.env.NODE_ENV === "development";

const HSTS_VALUE = "max-age=63072000; includeSubDomains; preload";

const PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=()",
  "geolocation=()",
  "payment=()",
  "usb=()",
  "magnetometer=()",
  "gyroscope=()",
  "interest-cohort=()",
].join(", ");

/** Une directivas y normaliza espacios/saltos de línea. */
function normalizePolicy(directives: string[]): string {
  return directives.join("; ").replace(/\s{2,}/g, " ").trim();
}

type CspSources = {
  script: string[];
  style: string[];
  img: string[];
  connect: string[];
  frame: string[];
  font: string[];
};

/**
 * Orígenes externos permitidos según la configuración.
 *
 * Punto de extensión documentado para la tarea de publicidad/analítica:
 * si se habilita AdSense (`ADSENSE_ENABLED=true`) o GA4
 * (`GA4_MEASUREMENT_ID`), se añaden aquí los dominios oficiales. Sin esas
 * variables el sitio queda con `default-src 'self'` y no carga terceros.
 */
function externalSources(): CspSources {
  const sources: CspSources = {
    script: [],
    style: [],
    img: [],
    connect: [],
    frame: [],
    font: [],
  };

  if (process.env.ADSENSE_ENABLED === "true") {
    sources.script.push(
      "https://pagead2.googlesyndication.com",
      "https://partner.googleadservices.com",
      "https://tpc.googlesyndication.com",
      "https://googleads.g.doubleclick.net",
    );
    sources.img.push(
      "https://pagead2.googlesyndication.com",
      "https://googleads.g.doubleclick.net",
      "https://www.google.com",
    );
    sources.connect.push(
      "https://pagead2.googlesyndication.com",
      "https://googleads.g.doubleclick.net",
      "https://www.google.com",
    );
    sources.frame.push(
      "https://googleads.g.doubleclick.net",
      "https://tpc.googlesyndication.com",
      "https://www.google.com",
    );
  }

  if (process.env.GA4_MEASUREMENT_ID) {
    sources.script.push("https://www.googletagmanager.com");
    sources.img.push("https://www.google-analytics.com");
    sources.connect.push(
      "https://www.google-analytics.com",
      "https://region1.google-analytics.com",
    );
  }

  return sources;
}

function withSources(base: string[], extra: string[]): string[] {
  return extra.length > 0 ? [...base, ...extra] : base;
}

/** CSP del sitio público: sin nonce (permite páginas estáticas/ISR). */
export function buildPublicContentSecurityPolicy(): string {
  const external = externalSources();
  const devConnect = isDevelopment ? ["ws:", "wss:"] : [];

  return normalizePolicy([
    "default-src 'self'",
    // React/Next emiten scripts inline para la hidratación de páginas estáticas.
    // Al no usar nonce en el sitio público, 'unsafe-inline' es necesario aquí.
    `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""} ${withSources([], external.script).join(" ")}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${withSources([], external.img).join(" ")}`.trim(),
    `font-src 'self' data: ${withSources([], external.font).join(" ")}`.trim(),
    `connect-src 'self' ${withSources(devConnect, external.connect).join(" ")}`.trim(),
    `frame-src 'self' ${withSources([], external.frame).join(" ")}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ]);
}

/** CSP estricta del panel administrativo, con nonce por request. */
export function buildAdminContentSecurityPolicy(nonce: string): string {
  return normalizePolicy([
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    // Las hojas del panel pueden incluir `style` en línea (Tailwind + Radix);
    // el nonce no aplica a atributos style, así que se permite 'unsafe-inline'
    // solo para estilos (los scripts siguen estrictos).
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${isDevelopment ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ]);
}

function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((cookie) => {
    if (!cookie.value) return false;
    return SESSION_COOKIE_NAMES.some(
      (name) => cookie.name === name || cookie.name.startsWith(`${name}.`),
    );
  });
}

function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function isAdminApiPath(pathname: string): boolean {
  return pathname === "/api/admin" || pathname.startsWith("/api/admin/");
}

function applySecurityHeaders(
  response: NextResponse,
  options: { contentSecurityPolicy: string; noindex?: boolean },
): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", PERMISSIONS_POLICY);
  response.headers.set("Content-Security-Policy", options.contentSecurityPolicy);

  if (isProduction) {
    response.headers.set("Strict-Transport-Security", HSTS_VALUE);
  }

  if (options.noindex) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const adminArea = isAdminPath(pathname);
  const adminApi = isAdminApiPath(pathname);

  // --- Redirecciones administrables (301/302) desde la base de datos ---
  // Antes de la lógica existente, pero sin tocar panel/API ni peticiones que
  // no sean navegación: un POST de Server Action nunca debe redirigirse.
  if (
    !adminArea &&
    !adminApi &&
    (request.method === "GET" || request.method === "HEAD")
  ) {
    const resolution = await findRedirectForPath(pathname);
    if (resolution) {
      const target = new URL(resolution.destination, request.url);
      // 301/302 explícitos: se conserva la semántica configurada en el panel.
      const redirectResponse = NextResponse.redirect(
        target,
        resolution.statusCode,
      );
      return applySecurityHeaders(redirectResponse, {
        contentSecurityPolicy: buildPublicContentSecurityPolicy(),
      });
    }
  }

  // --- Verificación optimista (solo presencia de cookie; sin base de datos) ---
  if ((adminArea || adminApi) && !hasSessionCookie(request)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    const redirectResponse = NextResponse.redirect(loginUrl, 307);
    return applySecurityHeaders(redirectResponse, {
      contentSecurityPolicy: buildPublicContentSecurityPolicy(),
      noindex: true,
    });
  }

  // --- Cabeceras que el render del servidor puede leer ---
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", `${pathname}${search}`);

  let contentSecurityPolicy: string;

  if (adminArea) {
    const nonce = Buffer.from(randomUUID()).toString("base64");
    // Next.js lee el nonce de esta cabecera y lo aplica a sus scripts inline.
    requestHeaders.set("x-nonce", nonce);
    contentSecurityPolicy = buildAdminContentSecurityPolicy(nonce);
  } else {
    contentSecurityPolicy = buildPublicContentSecurityPolicy();
  }

  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });

  return applySecurityHeaders(response, {
    contentSecurityPolicy,
    noindex: adminArea || adminApi,
  });
}

export const config = {
  matcher: [
    /*
     * Todas las rutas excepto assets estáticos y optimización de imágenes.
     * `/api/*` se incluye a propósito: `/api/admin/*` debe pasar por el filtro
     * optimista y las cabeceras también aplican a las respuestas de API.
     * Los Server Actions son POST a la ruta de la página, por lo que también
     * quedan cubiertos.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|map|woff2?|ttf|otf|txt|xml)$).*)",
  ],
};
