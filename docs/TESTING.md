# Pruebas y verificación

Estado de la verificación al **2026-12-04**. Todas las cifras provienen de
ejecuciones reales en la máquina de desarrollo; lo que no se pudo medir se dice
explícitamente.

## 1. Puerta de calidad local

```bash
pnpm verify          # prisma validate + tsc + eslint + vitest + build + escaneo de secretos
pnpm test:e2e        # Playwright (build + servidor de pruebas aislado + 40 specs)
```

`scripts/verify.mjs` ejecuta en orden:

| Paso | Comando | Resultado |
|---|---|---|
| Esquema Prisma | `prisma validate` | ✅ válido |
| TypeScript strict | `tsc --noEmit` | ✅ 0 errores |
| ESLint | `eslint .` | ✅ 0 errores |
| Unitarias + integración | `vitest run` | ✅ **820 pruebas / 79 archivos** |
| Build de producción | `next build` | ✅ 68 rutas prerenderizadas |
| Escaneo de secretos | patrones + `git ls-files` | ✅ sin secretos versionados |

## 2. Pruebas unitarias y de integración (820)

| Área | Qué cubre |
|---|---|
| Calculadoras (38) | Fórmulas con casos verificables, proporcionales, límites, redondeo HALF_UP, bloqueo por parámetro pendiente |
| Contrato del catálogo | 38 herramientas, slugs/claves únicos, contenido editorial obligatorio, parámetros del catálogo congelado, relacionadas resolubles, esquemas que rechazan formularios vacíos |
| Integración con PostgreSQL | Precedencia de parámetros por fecha, IVA con tarifa oficial, UVT→COP, **bloqueo de UVT 2024**, liquidación laboral desbloqueada, retención bloqueada, las 38 ejecutables sin excepciones |
| Fechas | Festivos de Colombia 2025 y 2026 completos, Pascua, Ley Emiliani, búsqueda de festivos, días hábiles, años bisiestos |
| Dinero | Redondeo HALF_UP (incluido medio peso), formatos `1.234.567,89` y `1,234,567.89`, valores no finitos |
| Autenticación | Vectores TOTP del RFC 6238, cifrado AES-256-GCM, bcrypt, política de contraseñas, tokens de reset de un solo uso, rate limiting, anti open-redirect, RBAC |
| IA | Adaptador contra servidor HTTP local (éxito, 401, 429+reintento, timeout, JSON inválido), plantillas, CSV masivo, presupuestos, `processJob` con proveedor falso |
| Respaldos | Checksum SHA-256, retención, validación de rutas y argumentos |
| QA | Parser de JSON-LD y normalización del sitemap |
| Indicadores | Parseo de la TRM, ventana de vigencia (6 h), rechazo de payloads inválidos y formato de TRM/IPC/UVT |
| Admin | Validación de slugs, MIME permitidos, anti path-traversal, orden de menús, estados |

**No hay pruebas omitidas** (`skip`) ni `expect(true)`.

## 3. Pruebas end-to-end (Playwright) — **40/40 en verde**

Ejecutadas con Chromium real, build de producción, base `calculaco_test` aislada
(`scripts/setup-test-db.mjs`), servidor en `127.0.0.1:3201` (wrapper
`tests/e2e/server.mjs`). Última corrida: **40 passed (1.6 min)**.

| Spec | Qué verifica |
|---|---|
| `public-home` (5) | 200 + H1 exacto, header/footer, navegación al catálogo, tema claro/oscuro con persistencia, menú móvil 390×844, enlaces del footer a fichas reales |
| `search` (3) | Resultados reales navegables, estado vacío, `noindex` |
| `calculator` (4) | IVA: H1, formulario, JSON-LD (`BreadcrumbList`+`FAQPage`+`WebPage`, sin `aggregateRating`), FAQ/fuentes, **119.000 → 238.000 sin recarga**, copiar al portapapeles, «Imprimir» invoca `window.print`; cesantías con resultado o bloqueo honesto |
| `auth-admin` (4) | `/admin` sin sesión → `/login?next=`; login real, dashboard y cierre de sesión; **EDITOR recibe `/admin/sin-permiso` en `/admin/usuarios`** sin filtrar correos; SUPERADMIN sí entra |
| `admin-crud` (1) | Crea/renombra una categoría desde la UI, verifica el sitio público y comprueba `AuditLog` create+update con actor y `before/after` |
| `security-headers` (3) | `nosniff`, `Referrer-Policy`, `DENY`, `Permissions-Policy`, CSP, HSTS; `/admin` con nonce por petición (el nonce de los scripts coincide con el de la cabecera); `/api/health` real |
| `seo` (4) | Sitemap con `<loc>` absolutas, sin `/admin` ni `/buscar`; `robots.txt` con `Sitemap:` y `Disallow: /admin`; canonical absoluto; 404 personalizada |
| `a11y` (4) | axe-core WCAG 2.0/2.1/2.2 A+AA en home, ficha de calculadora, login y listado del panel: **0 violaciones serious/critical** |
| `perf` (2) | Medición real de LCP/CLS/Event Timing con `PerformanceObserver` |
| `growth` (10) | Valores legales por año (índice, año verificado, año pendiente, sitemap), compartir cálculo por URL (resultado en servidor + canonical limpio + botón «Copiar enlace») PWA (manifest instalable, service worker y página offline) e indicadores oficiales (TRM, IPC y UVT) |

### Core Web Vitals medidas (Chromium headless local, build de producción, sin throttling)

| Página | LCP | CLS | INP (aprox. Event Timing) | TTFB |
|---|---|---|---|---|
| `/` | **156 ms** (elemento `<h1>`) | **0.0000** | 56 ms (3 eventos) | 7 ms |
| `/calculadoras/tributaria/iva` | **196 ms** (elemento `<p>`) | **0.0000** | no medible en esa corrida (sin eventos) | 7 ms |

Objetivos del encargo: LCP < 2500 ms, CLS < 0.1, INP < 200 ms → **cumplen** en
laboratorio local. Limitaciones declaradas: sin throttling de red, sin CPU
throttling y sin datos de campo (CrUX); INP es una aproximación por Event Timing,
no el percentil 98 de usuarios reales.

## 4. Verificación manual con servidor de producción

`next start` en `http://127.0.0.1:3200` (build de producción):

| Ruta | Estado |
|---|---|
| `/`, `/blog`, `/guias`, `/categorias`, `/buscar?q=iva`, `/paginas/privacidad`, `/contacto`, `/sobre-nosotros` | 200 |
| `/calculadoras`, ficha de IVA y liquidación laboral | 200 (resultado inicial en el HTML) |
| `/sitemap.xml` (58 URLs), `/robots.txt`, `/api/health` | 200 |
| `/admin` sin sesión | 307 → `/login?next=%2Fadmin` |
| Ruta inexistente | 404 personalizada |

Comprobaciones de contenido: H1 «Calculadoras gratuitas para Colombia», resultado
de IVA `$ 119.000` renderizado en servidor, JSON-LD parseable, sitemap sin
`/admin`, `robots.txt` con `Disallow: /admin` y `Sitemap:` absoluto.

## 5. Pruebas de respaldo y restauración

- `pnpm backup` → `calculaco_dev-<fecha>.dump.gz` de 58 295 bytes, SHA-256
  verificado con `Get-FileHash` independiente, `BackupRecord` en `COMPLETED`.
- `pg_restore --list` → 249 entradas; restauración real en una base de ensayo con
  conteos correctos (usuarios, calculadoras, artículos).
- Salvaguardas: sin `--yes` no restaura; checksum incorrecto falla; ruta fuera de
  `BACKUP_ROOT` rechazada.

## 5b. Build de imagen Docker sin base de datos (Dokploy)

El `next build` dentro de la imagen se ejecuta **sin PostgreSQL**. Verificación
real (simulando el contenedor):

```bash
DATABASE_URL="postgresql://build:build@127.0.0.1:5999/calc?connect_timeout=1" pnpm build
# exit 0 · "Compiled successfully" · páginas prerenderizadas con datos vacíos
# warnings esperados: "Build sin base de datos: … devuelve valor vacío"
```

Las páginas se regeneran al arrancar el contenedor: el entrypoint llama a
`POST /api/revalidate` (protegido con `REVALIDATE_SECRET`) y precalienta `/`,
`/calculadoras`, `/valores-legales`, `/blog` y `/sitemap.xml`.
Arranque con base real: verificado con `pnpm start` + `POST /api/revalidate` (200 con secreto, 401 sin él).

**Artefacto standalone (lo que ejecuta el contenedor)**: ejecutado desde.next/standalone con variables reales → `/api/health` 200 (`database: ok`), home 200 con contenido, calculadora 200 y `/api/revalidate` 401 sin secreto.

## 6. Cómo ejecutar cada suite

```bash
pnpm test                 # unitarias + integración (usa DATABASE_URL para las de BD)
pnpm test:e2e             # e2e completo (prepara calculaco_test, compila y sirve en 3201)
pnpm verify               # puerta completa (sin e2e)
```

Variables del e2e: `E2E_SERVE_IN_PLACE=1` sirve el `.next` del proyecto en lugar
de la copia congelada (necesario en Windows si el copiado de enlaces falla);
`E2E_SKIP_BUILD=1` reutiliza el build; `PW_REUSE_SERVER=1` reutiliza un servidor
ya levantado en 3201.
