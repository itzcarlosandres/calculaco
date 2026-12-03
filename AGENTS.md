<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# CalculaCO — instrucciones permanentes

Plataforma de calculadoras laborales, financieras, tributarias y de utilidad para
Colombia. **Calcula fácil. Decide mejor.**

## Hechos del proyecto (no volver a comprobarlos)

- Next.js **16.5.0** (App Router, Turbopack), React **19.3.1**, TypeScript strict,
  Tailwind CSS **4** (vía `@tailwindcss/turbopack`, sin pipeline PostCSS),
  Prisma **6.19.3** + PostgreSQL 16, Auth.js **5.0.0-beta.32**, Zod **4**,
  pnpm 11, Node 26.
- Next 16 renombra `middleware.ts` → **`proxy.ts`**. La guía está en
  `node_modules/next/dist/docs/app/getting-started/proxy.md`.
- Cache Components (`cacheComponents`) está **desactivado** a propósito: se usa
  el modelo de ISR/caché clásico (`export const revalidate`, `revalidatePath`).
- Base de datos local: PostgreSQL 16 en `127.0.0.1:5432`, bases
  `calculaco_dev` (desarrollo) y `calculaco_test` (e2e). Credenciales en `.env`
  (ignorado por git). **Nunca** versionar `.env`.
- El puerto 3000 está ocupado por otro proyecto: usar **3200** (desarrollo y
  producción local) y **3201** para Playwright.
- `web_search` y `web_fetch` no funcionan en este entorno. Para consultar la web
  usar `pwsh` + `Invoke-WebRequest` (DuckDuckGo HTML:
  `https://html.duckduckgo.com/html/?q=...`).
- Docker **no está instalado** en la máquina de desarrollo: los archivos de
  despliegue se entregan validados por inspección y así se declara.
- No hay API key de DeepSeek, ni publisher de AdSense, ni credenciales de GA4 o
  Search Console. Esas integraciones se implementan y quedan **desactivadas**
  hasta que existan credenciales reales.

## Reglas de código

1. **Idioma**: UI, textos, docs y mensajes en español de Colombia; identificadores
   y comentarios técnicos en inglés cuando sean nombres de API.
2. **Capas**: `app/` → `features/` → `services/` → `repositories/` → Prisma.
   Ningún componente importa Prisma. Ninguna UI contiene fórmulas.
3. **Server Components por defecto**. `"use client"` solo en hojas interactivas.
4. Los motores de cálculo (`calculators/`) son funciones puras: sin Next, sin
   red, sin Prisma, sin IA. Se ejecutan también en pruebas.
5. **La IA nunca calcula** ni publica: solo redacta borradores que requieren
   aprobación humana.
6. **Nunca inventar** valores legales, decretos, URLs, cifras, estadísticas ni
   resultados de pruebas. Si falta un dato: se marca pendiente y se bloquea el
   cálculo dependiente.
7. **Dinero**: pesos colombianos con aritmética `decimal.js` y redondeo HALF_UP
   en los puntos definidos. Formateo con `Intl.NumberFormat("es-CO")`.
   Utilidades en `lib/money.ts` y `lib/format.ts`.
8. **Fechas**: Colombia es UTC−5 sin horario de verano. Las fechas civiles no se
   convierten de zona. Utilidades en `lib/dates.ts` (incluye festivos).
9. **HTML no confiable** (IA, usuarios) pasa siempre por `lib/sanitize.ts`.
10. **Secretos**: cifrados en reposo con `lib/crypto.ts`; nunca en logs, respuestas
    públicas ni git. Los logs pasan por `lib/logger.ts` (redacción automática).
11. **Accesibilidad**: WCAG 2.2 AA — foco visible, etiquetas, contraste,
    navegación por teclado, estados de carga/error/vacío.
12. **Sin botones decorativos**: si un control existe, funciona. Sin datos
    ficticios presentados como reales.

## Convenciones de parámetros legales

Las claves están congeladas (las usan los motores). No renombrar:

`smmlv`, `auxilio-transporte`, `auxilio-transporte-umbral-smmlv`,
`salario-integral-recargo`, `prima-dias`, `cesantias-dias`, `vacaciones-dias`,
`intereses-cesantias`, `salud-empleado`, `salud-empleador`, `pension-empleado`,
`pension-empleador`, `fsp-empleado`, `arl-clase-1` … `arl-clase-5`,
`caja-compensacion`, `sena`, `icbf`, `incapacidad-porcentaje-1-90`,
`incapacidad-porcentaje-91-180` (ver notas en `docs/LEGAL-PARAMS.md`),
`jornada-semanal-horas`, `recargo-nocturno`, `recargo-dominical-festivo`,
`hora-extra-diurna`, `hora-extra-nocturna`, `hora-extra-dominical-diurna`,
`hora-extra-dominical-nocturna`, `uvt`, `iva-general`, `gmf`.

## Verificación obligatoria

Antes de declarar terminado un módulo:

```bash
pnpm exec tsc --noEmit      # errores propios = 0
pnpm exec eslint .          # errores propios = 0
pnpm test                   # suites propias en verde
```

Los errores en archivos de otros workstreams en curso no son tuyos: repórtalos,
no los "arregles" fuera de tu alcance.

## Reglas de convivencia (trabajo paralelo)

- Escribe **solo** dentro del alcance de tu tarea asignada.
- **No** ejecutes `pnpm install`/`pnpm add` (las dependencias están fijadas).
  Si necesitas un paquete nuevo, detente y repórtalo.
- **No** modifiques `prisma/schema.prisma`, `pnpm-lock.yaml`, `.env` ni hagas
  commits de git: lo hace el lead.
- Si necesitas un cambio de esquema o de contrato compartido, repórtalo en vez
  de improvisarlo.
- Deja el código en español de Colombia para lo visible y en inglés para lo
  técnico; sin `any` injustificado ni `@ts-ignore`.
