# Arquitectura de CalculaCO

> Documento vivo. Última actualización: 2026-12-03.
> Decisiones que cambiaron respecto al plan inicial están marcadas con **ADR**.

## 1. Resumen

CalculaCO es un monolito modular Next.js (App Router) con PostgreSQL. Un solo
despliegue sirve el sitio público, el panel administrativo y una API interna
mínima; un proceso independiente (worker) consume la cola de generación de IA.

```
Navegador ──► Next.js (SSR/ISR + Server Actions) ──► PostgreSQL (Prisma)
                     │
                     └─► storage/ (media, respaldos)   Worker (tsx) ──► cola AIJob
                                                        └─► DeepSeek API (server-only)
```

## 2. Principios

1. **Server Components por defecto.** `"use client"` solo en hojas interactivas
   (formulario de calculadora, editor, menús, toggles).
2. **La lógica de negocio no vive en la UI.** `app/` compone; `features/` orquesta;
   `services/` decide; `repositories/` consulta; `calculators/` calcula.
3. **Motores puros y verificables.** Ningún motor importa Next, Prisma ni red.
4. **La IA no calcula ni publica.**
5. **Nada de datos inventados**: parámetros sin fuente quedan bloqueados.
6. **Seguridad por defecto**: RBAC en servidor, secretos cifrados, HTML saneado.

## 3. Estructura de carpetas

```
app/
  (public)/                 Sitio público (header/footer, ISR)
    calculadoras/           Índice, categoría y detalle de calculadora
  (auth)/                   Login, 2FA, recuperación de contraseña
  admin/                    Panel administrativo (dinámico, protegido)
  api/                      Route handlers (auth, health, media, analytics)
components/
  ui/                       Primitivas estilo shadcn/ui sobre Radix
  layout/                   Header, footer, navegación, tema
features/<dominio>/         Componentes + acciones de servidor por dominio
services/                   Reglas de negocio y composición
repositories/               Consultas Prisma (única capa que importa Prisma)
calculators/                Motores de cálculo y registro
lib/                        Utilidades transversales (env, db, crypto, fechas…)
types/                      Tipos compartidos de contrato
prisma/                     Esquema, migraciones y seed
worker/                     Proceso de la cola de IA
tests/                      Unitarias (vitest) y e2e (playwright)
docs/                       Documentación técnica
storage/                    Datos locales (media, respaldos) — NO versionado
```

## 4. Flujo de una calculadora

1. La página (Server Component, ISR) lee la ficha editorial de PostgreSQL y el
   motor del registro de código.
2. Renderiza el formulario a partir de `fields` y lo hidrata con
   `CalculatorRunner` (Client Component).
3. Al calcular, el cliente invoca la Server Action `runCalculatorAction`:
   - valida el origen (Server Actions) y el rate limit;
   - normaliza `"1.234.567"` → `1234567` y valida con el esquema Zod del motor;
   - resuelve el snapshot de parámetros legales para la fecha de cálculo;
   - bloquea si falta un parámetro obligatorio (`blockedResult`);
   - ejecuta el motor puro y devuelve `CalcResult` serializable;
   - registra un evento agregado **sin** los valores del usuario.
4. La UI muestra métricas, desglose, gráficos, notas, fuentes, y permite copiar,
   imprimir/guardar PDF y compartir.

**ADR-001 — Ejecución en servidor en lugar de cliente.** El plan inicial
contemplaba ejecutar los motores en el navegador con un snapshot de parámetros
embebido. Se descartó por: (a) enviar 37 motores al cliente sin necesidad,
(b) riesgo de parámetros obsoletos en HTML cacheado, (c) necesidad de una sola
fuente de verdad para la resolución de vigencias. La latencia de una acción local
es de milisegundos y no hay recarga de página.

**ADR-002 — Periodo de cálculo único.** Un cálculo usa el snapshot vigente en la
fecha de referencia (hoy, o 31-dic del año seleccionado). Para liquidaciones que
cruzan cambios normativos, el usuario debe revisar cada tramo; se advierte en la
metodología.

**ADR-003 — Cache Components desactivado.** `cacheComponents`/`partialPrefetching`
de Next 16 se desactivaron para usar ISR clásico (`revalidate`, `revalidatePath`).
El modelo estricto obligaba a envolver cada lectura dinámica en `<Suspense>` en
todo el panel administrativo, multiplicando el riesgo de bloqueos de prerender.

**ADR-004 — Proxy en lugar de middleware.** Next 16 renombró `middleware.ts` a
`proxy.ts`; se usa `proxy.ts` para headers de seguridad, CSP del panel, protección
optimista de `/admin` y redirecciones 301/302 desde base de datos.

**ADR-005 — Búsqueda en memoria con índice cacheado.** La búsqueda no usa
`ILIKE` ni la extensión `unaccent`: se construye un índice de ~60 entradas
(calculadoras, categorías, artículos y páginas), se cachea una hora con
`unstable_cache` y se filtra en memoria con normalización sin tildes y sinónimos.
Es más preciso y no exige privilegios de base de datos; si el catálogo creciera a
miles de entradas, el paso siguiente es un índice `pg_trgm`/`tsvector`.

**ADR-006 — Compartir cálculos solo por URL.** El enlace incluye únicamente los
campos que difieren de los valores iniciales (`?monto=200000&periodo=2026`). El
servidor valida y recalcula al abrir la página, y el canonical apunta a la URL
limpia para evitar contenido duplicado. No se guarda ningún dato del usuario.

**ADR-007 — PWA con cálculo local como respaldo.** El servidor sigue siendo la
vía principal (parámetros frescos y registro de uso). El service worker cachea
las páginas visitadas con su snapshot de parámetros; si la red falla, el runner
importa un chunk aparte con los motores puros y calcula en el dispositivo. El
motor es determinista, así que el resultado es el mismo que daría el servidor
para ese snapshot. Se avisa en pantalla que se calculó sin conexión.

## 5. Datos

- PostgreSQL 16 + Prisma 6. Esquema en `prisma/schema.prisma`, migraciones en
  `prisma/migrations`, documentación en `docs/DATABASE.md`.
- Dinero en `Decimal(18,2)`; en los motores, pesos con `decimal.js` y redondeo
  HALF_UP en los puntos definidos por cada concepto.
- Fechas de vigencia comparadas como fechas civiles (medianoche UTC); Colombia
  es UTC−5 sin DST.
- Contenido editorial con borrado lógico (`deletedAt`) e historial de versiones.

## 6. Caché e invalidación

| Contenido | Estrategia |
|---|---|
| Home, categorías, calculadoras, páginas, blog | ISR `revalidate = 3600` |
| Panel administrativo | Dinámico (sesión + datos frescos) |
| Endpoints de salud y analítica | `no-store` |
| Invalidación al publicar/editar | `revalidatePath` desde Server Actions del panel |

## 7. IA y worker

- Adaptador de proveedor en `lib/ai/` (server-only) con cifrado AES-256-GCM de la
  API key. DeepSeek implementado; el contrato permite otro proveedor.
- Cola persistente `AIJob` en PostgreSQL con claim atómico
  (`FOR UPDATE SKIP LOCKED`), concurrencia limitada, reintentos, cancelación,
  deduplicación y control de presupuesto (`AIUsage`).
- El worker (`worker/index.ts`) es un proceso separado; escribe latido en
  `SiteSetting` para el health check.
- Toda salida de IA se sanitiza y se guarda como borrador (`PENDING_REVIEW`).

## 8. Rendimiento

- Server Components + ISR: el HTML viaja renderizado.
- Gráficos (Recharts) se cargan con `next/dynamic` solo en resultados con gráfico.
- Fuentes autohospedadas con `next/font` y `display: swap`.
- Imágenes de la biblioteca servidas por Route Handler con caché inmutable y
  tamaños generados con `sharp`; dimensiones explícitas para evitar CLS.
- Espacios publicitarios reservados por CSS para no provocar desplazamiento.

## 9. Accesibilidad

WCAG 2.2 AA: contraste, foco visible, etiquetas asociadas, `aria-live` en
resultados, objetivos táctiles ≥ 44 px, navegación por teclado, `prefers-reduced-motion`
respetado y textos alternativos obligatorios en multimedia.

## 10. Decisiones de seguridad

Ver `docs/SECURITY.md`. Resumen: JWT de Auth.js con registro de sesión en base de
datos, RBAC granular, 2FA TOTP, rate limiting, CSP estricta en el panel, cookies
HttpOnly/Secure, secretos cifrados y auditoría de mutaciones.
