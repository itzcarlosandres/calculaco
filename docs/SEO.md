# SEO técnico, publicidad y analíticas

## 1. Renderizado y indexación

| Ruta | Estrategia | Indexación |
|---|---|---|
| `/` | ISR (`revalidate = 3600`) | index, follow |
| `/calculadoras` | ISR | index, follow |
| `/calculadoras/[categoria]` | SSG + ISR (`generateStaticParams`) | index, follow |
| `/calculadoras/[categoria]/[slug]` | SSG + ISR | index, follow |
| `/blog`, `/guias` | ISR | index, follow |
| `/blog/[slug]` | SSG + ISR | index, follow |
| `/paginas/[slug]` | ISR | según `Page.noindex` |
| `/buscar` | dinámica | **noindex** |
| `/admin/**`, `/login`, `/recuperar-contrasena` | dinámica | **noindex** (cabecera y `robots.txt`) |
| Borradores y programados | no publicados | no accesibles públicamente |

La invalidación se hace con `revalidatePath` al publicar o editar desde el panel.

## 2. Metadatos

- Metadata API de Next por ruta: título, descripción, canonical absoluto, Open
  Graph y Twitter Cards.
- `metadataBase` configurado desde `NEXT_PUBLIC_SITE_URL`.
- Títulos con plantilla `%s · CalculaCO`.
- Las calculadoras usan `seoTitle`/`seoDescription` de la base de datos cuando
  existen y, si no, la descripción corta del motor.
- `sitemap.xml` y `robots.txt` generados dinámicamente.
- **Páginas de valores legales por año** (`/valores-legales`,
  `/valores-legales/{parametro}` y `/valores-legales/{parametro}/{anio}`): cubren
  búsquedas estacionales como «salario mínimo 2026» o «UVT 2026» con el valor
  verificado, la norma, la fuente y el histórico. Se generan desde las versiones
  de `LegalParameter` y se incluyen en el sitemap (85 URLs en la última corrida).
- **Enlaces compartidos de cálculo** (`?monto=…`): el canonical siempre apunta a
  la URL limpia para evitar contenido duplicado; no se indexan las variantes.
- Control de indexación con `noindex` por ruta y por página (`Page.noindex`).

## 3. Datos estructurados (JSON-LD)

Se generan solo para lo que la página realmente es; nunca se inventan reseñas,
puntuaciones ni valoraciones.

| Tipo | Dónde |
|---|---|
| `WebSite` (+ `SearchAction`) | home |
| `Organization` | home |
| `BreadcrumbList` | calculadoras, categorías, artículos, páginas |
| `WebPage` | detalle de calculadora |
| `FAQPage` | calculadoras con preguntas frecuentes |
| `Article` | artículos del blog |
| `CollectionPage` | listados |

Los nodos se emiten como un único `@graph` y se validan en pruebas de estructura.

## 4. Redirecciones

- Tabla `Redirect` administrable (`fromPath → toPath`, 301/302, activa).
- Se aplican en `proxy.ts` antes de resolver la ruta, con caché y protección
  contra bucles (máximo de saltos, sin destino igual al origen).
- Si la lectura de la base falla, el sitio sigue funcionando sin redirecciones.
- Las URL antiguas deben darse de alta con 301; nunca se dejan 404 silenciosos.

## 5. Google AdSense (desactivado por defecto)

- Ubicaciones administrables en `AdPlacement`: después de la introducción, entre
  secciones, después del resultado, sidebar de escritorio y dentro de artículos.
- Activación global (`ads.enabled`), por tipo de página y exclusiones.
- `ads.txt` dinámico desde `SiteSetting` (`text/plain`).
- `AdSlot` reserva espacio con dimensiones mínimas para minimizar el CLS y no
  renderiza nada si la publicidad está desactivada o falta configuración.
- Carga del script de AdSense diferida (`afterInteractive`) y **condicionada al
  consentimiento** del usuario.
- Prohibido: clics incentivados, recargas publicitarias, publicidad que simule
  botones de cálculo o descarga, o tráfico artificial.
- **Requisito pendiente**: para tráfico del EEE y Reino Unido Google exige una
  CMP certificada; hasta contar con ella la publicidad debe permanecer apagada.

## 6. Analíticas

- Analítica interna propia: `AnalyticsEvent` y `SearchLog` en la base de datos.
- Endpoint `POST /api/analytics/event` con allowlist de tipos y campos, rate
  limit y hash de IP; **rechaza** cualquier payload con importes, salarios,
  deudas o ingresos.
- GA4 configurable, desactivado por defecto y supeditado a consentimiento.
- Nunca se envían a terceros los valores introducidos en las calculadoras.
- Métricas del panel: cálculos por herramienta, búsquedas populares, páginas más
  visitadas y errores de cálculo, todas calculadas con datos reales.

## 7. Google Search Console

- Verificación por metaetiqueta configurable.
- La integración con la API (consultas, cobertura, inspecciones) requiere
  credenciales OAuth o service account que **no están configuradas**; el panel
  muestra el estado «no configurado» en lugar de datos simulados.
- El `sitemap.xml` se envía manualmente desde Search Console.

## 8. Prevención de contenido duplicado

- Canonical explícito en cada ruta.
- Paginación con canonical autorreferente y `noindex` cuando no aporta.
- Búsqueda interna `noindex`.
- Una sola URL por calculadora: `/calculadoras/{categoria}/{slug}`; las variantes
  se resuelven con redirección 301.
- Las páginas sin contenido suficiente no se publican (estado `DRAFT`).

## 9. Rendimiento (SEO)

Ver `docs/TESTING.md` para las mediciones reales. Objetivos: LCP < 2.5 s,
CLS < 0.1, INP < 200 ms. Sin scripts de terceros activos por defecto.

## 10. Implementación concreta (task-10)

### 10.1 Módulos y puntos de integración

| Archivo | Responsabilidad |
|---|---|
| `lib/seo/urls.ts` | `absoluteUrl`, `normalizePathname`, `isExcludedPath` |
| `lib/seo/metadata.ts` | `buildPageMetadata({ title, description, path, image, noindex, type })` |
| `lib/seo/jsonld.ts` + `lib/seo/jsonld-script.tsx` | Nodos `Organization`, `WebSite` (+`SearchAction`), `BreadcrumbList`, `Article`, `CollectionPage`, `FAQPage` y componente `<JsonLd />` |
| `lib/seo/sitemap.ts` / `sitemap-data.ts` | Construcción pura y lectura Prisma cacheada (`unstable_cache`, tag `seo:sitemap`, 1 h) |
| `lib/seo/robots.ts` / `robots.server.ts` | Construcción pura y lectura de `seo.robotsDisallow` |
| `lib/seo/redirects.ts` / `redirects.server.ts` | Normalización, anti-bucle, almacén con TTL y lectura Prisma |
| `lib/seo/search-console.ts` / `search-console.server.ts` | Estado «no configurado» y verificación por metaetiqueta |
| `features/ads/**` | Configuración, servicio, `AdSlot`, `AdUnit`, `ConsentBanner`, `Consent` |
| `features/analytics/**` | Allowlist de eventos, `trackEvent`, `AnalyticsProvider`, `Analytics` |

**Montaje pendiente en el layout público** (otro workstream es dueño de
`app/(public)/layout.tsx`; no se editó aquí):

```tsx
// app/(public)/layout.tsx
import { Consent } from "@/features/ads/components/consent";
import { Analytics } from "@/features/analytics/components/analytics";

<SiteHeader />
<main …>{children}</main>
<SiteFooter />
<Consent />      {/* banner solo si ads/GA4 están activos */}
<Analytics />    {/* GA4 solo si analytics.enabled + consentimiento */}
```

Los metadatos de Search Console se fusionan con:

```ts
import { buildSearchConsoleVerificationMetadata } from "@/lib/seo/search-console.server";

export async function generateMetadata(): Promise<Metadata> {
  return { ...baseMetadata, ...(await buildSearchConsoleVerificationMetadata()) };
}
```

`<AdSlot />` se usa dentro de las páginas públicas:

```tsx
<AdSlot placementKey="after-result" context="calculators" path="/calculadoras/laboral/prima-de-servicios" />
```

### 10.2 Sitemap

- Rutas: `/`, `/calculadoras`, `/categorias`, `/blog`, `/guias`, `/contacto`,
  cada categoría activa (`/calculadoras/{cat}`), cada calculadora publicada,
  cada artículo publicado y cada página publicada con `noindex = false`.
- Nunca incluye borradores, archivados, borrados lógicos, `/admin`, `/api`,
  `/login`, `/buscar` ni páginas con `SEOSetting.noindex` por ruta.
- `lastModified` = `max(updatedAt, publishedAt)` real; nunca `new Date()`.
- Límite de 45.000 URLs (margen sobre las 50.000 del protocolo) y `take` en
  las consultas.
- `app/sitemap.ts` usa `revalidate = 3600`; la invalidación inmediata es
  `revalidateTag("seo:sitemap")` desde una Server Action al publicar.

### 10.3 robots.txt

- Producción: `Allow: /` + `Disallow` obligatorios (`/admin`, `/api`,
  `/buscar`, `/login`, `/recuperar-contrasena`, `/restablecer-contrasena`) más
  `seo.robotsDisallow`, y `Sitemap` absoluto.
- `NODE_ENV !== "production"`: `Disallow: /` (modo desindexado) para que un
  staging o túnel público no se indexe; no se publica `Sitemap`.
- La configuración administrable se sanea: rutas externas, protocol-relative,
  `/`, espacios o caracteres de control se descartan.

### 10.4 Redirecciones

- `proxy.ts` consulta la tabla `Redirect` **antes** de la lógica existente,
  solo para `GET`/`HEAD` y nunca sobre `/admin`, `/api`, autenticación,
  búsqueda, `/_next` o `storage`.
- Caché en memoria de 60 s (TTL de fallo 15 s, timeout de lectura 750 ms).
  Si PostgreSQL falla se conserva la última lectura buena y el sitio sigue
  sirviendo; un cambio tarda como máximo un minuto en propagarse.
- Anti-bucle: máximo 3 saltos, sin origen igual al destino, sin ciclos y sin
  cadenas que continúen más allá del límite. Destinos externos descartados.
- `invalidateRedirectCache()` queda disponible para que el panel invalide al
  editar; si no se llama, el TTL de 60 s sigue siendo suficiente.
- Los 301/302 se emiten con `NEXT_PUBLIC_SITE_URL` (misma cabecera CSP pública).

### 10.5 AdSense (desactivado por defecto)

Activación en **dos pasos obligatorios** (defensa en profundidad):

1. `ADSENSE_ENABLED=true` y `ADSENSE_PUBLISHER_ID=ca-pub-…` en el entorno: la
   CSP de `proxy.ts` solo agrega los dominios oficiales de Google si la
   variable existe.
2. En el panel: `ads.enabled = true`, `ads.publisherId` válido, cada
   `AdPlacement` activo con `adSlotId` numérico y sus banderas por tipo de
   página; `ads.adsTxtContent` con el contenido real de `ads.txt`.

Sin los dos pasos, `AdSlot` devuelve `null` y no se reserva espacio ni se
solicita el script. La unidad reserva el alto mínimo por formato y carga el
script con `next/script` (`afterInteractive`) **solo tras consentimiento**.

`/ads.txt` devuelve el contenido configurado con `text/plain` y `404` si está
vacío; no se generan registros ni se inventan certificados.

> **Requisito legal**: para tráfico del EEE y Reino Unido Google exige una CMP
> certificada e integrada con AdSense. `ConsentBanner` es un consentimiento
> propio, **no** una CMP certificada: la publicidad debe permanecer apagada
> para ese tráfico (y, por precaución, en general) hasta integrar una CMP
> válida. Para el resto de tráfico, el consentimiento se guarda en la cookie
> `calculaco_consent` (180 días, `SameSite=Lax`) y se puede rechazar.

### 10.6 Analítica

- `POST /api/analytics/event`: allowlist de tipos (`page_view`,
  `calculator_view`, `calculator_run`, `search`) y campos (ruta interna, slug,
  término normalizado, `outcome`). Payload con claves como `salario`,
  `amount`, `monto`, `deuda`, `result` → `400 datos_no_permitidos`; no se
  escribe nada.
- Rate limit `RATE_LIMITS.analytics` por IP hasheada, `DNT`/`Sec-GPC`
  respetados, `ipHash`/`userAgentHash` con `privacyHash`. Nunca se registran
  valores de las calculadoras.
- `trackEvent` (cliente) exige consentimiento de analítica y revalida el
  payload; es best-effort y no lanza.
- GA4 (`AnalyticsProvider`) requiere `analytics.enabled` + consentimiento y
  `GA4_MEASUREMENT_ID` en el entorno (para la CSP). Con `anonymize_ip` y sin
  `user_id`.

### 10.7 Search Console

- La API **no** está integrada: requiere OAuth 2.0 o una service account con
  acceso a la propiedad. El estado se declara como `not_configured`; no se
  simulan consultas, cobertura ni inspecciones.
- La verificación por metaetiqueta se configura con
  `SiteSetting["seo.googleSiteVerification"]` o, alternativamente, una fila
  `SEOSetting` con `scope = "google-site-verification"` y el token en `title`.
  La propiedad se toma de `seo.searchConsoleSite` / `GOOGLE_SEARCH_CONSOLE_SITE`.
- El sitemap se envía manualmente desde Search Console.

### 10.8 Pendientes por credenciales

| Integración | Estado real |
|---|---|
| AdSense | Sin cuenta ni Publisher ID: todo desactivado; `ads.txt` responde 404 |
| GA4 | Sin `GA4_MEASUREMENT_ID`: no se carga ningún script |
| Search Console | Sin OAuth/service account: solo verificación por metaetiqueta |

### 10.9 Verificación ejecutada

```bash
pnpm exec vitest run tests/unit/seo        # 8 archivos, 68 pruebas en verde
pnpm exec eslint lib/seo features/ads features/analytics app/sitemap.ts \
  app/robots.ts app/ads.txt app/api/analytics proxy.ts tests/unit/seo  # 0 errores
pnpm exec tsc --noEmit                    # 0 errores propios
```
