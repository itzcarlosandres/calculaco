# Hoja de ruta y estado de fases

Estado al **2026-12-04**. La columna «Estado» refleja lo que está implementado y
verificado, no lo que se planeó. Lo que no está terminado se dice explícitamente.

| Fase | Alcance | Estado |
|---|---|---|
| 0 | Arquitectura, documentación, AGENTS.md, scaffold, esquema y migración | ✅ Completa |
| 1 | Base de datos, autenticación y seguridad | ✅ Completa |
| 2 | Sistema de diseño y frontend público | ✅ Completa (páginas de contenido en cierre) |
| 3 | Motor de calculadoras y parámetros legales | ✅ Completa (37 herramientas) |
| 4 | Panel administrativo y CMS | 🟡 Núcleo completo; CMS editorial en cierre |
| 5 | Integración DeepSeek y AI Studio | 🟡 Implementada; **bloqueada por falta de API key** |
| 6 | SEO, publicidad y analíticas | 🟡 SEO técnico y analítica interna; AdSense/GA4 apagados por falta de credenciales |
| 7 | Pruebas, optimización y accesibilidad | 🟡 Unitarias completas; e2e y medición de rendimiento en cierre |
| 8 | Docker, despliegue, respaldos y documentación | ✅ Archivos y respaldos probados; **Docker no ejecutable en esta máquina** |

## Detalle por fase

### Fase 0 — Fundaciones ✅
- Next 16.5 + React 19 + TypeScript strict + Tailwind 4 + shadcn-style.
- Esquema Prisma completo (35 modelos), migración aplicada, seed idempotente.
- Librerías base: `env`, `db`, `crypto`, `money`, `dates` (festivos de Colombia),
  `format`, `sanitize`, `logger`, `rate-limit`, `permissions`.
- Contratos congelados: `calculators/types.ts`, `types/legal-parameters.ts`,
  `types/auth.ts`.
- `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/SECURITY.md`.

### Fase 1 — Auth y seguridad ✅
- Auth.js 5 con Credentials + JWT, registro de sesiones en base de datos y
  revocación.
- RBAC granular (35 permisos, 5 roles), guards `assertPermission`/`requirePermission`.
- 2FA TOTP (RFC 6238) con códigos de recuperación, enrolamiento con QR.
- Recuperación de contraseña con token hasheado y un solo uso.
- Rate limiting, headers de seguridad, CSP mixta (nonce en `/admin`).
- Auditoría de accesos y mutaciones.

### Fase 2 — Diseño y frontend público ✅
- Tokens de la paleta institucional, modo claro/oscuro, tipografía Inter.
- 29 primitivas de UI accesibles.
- Header con buscador y menú móvil, footer completo.
- Home, calculadoras, categorías, blog, guías, búsqueda, institucionales y 404.

### Fase 3 — Calculadoras ✅
- 37 herramientas: 15 laborales, 11 financieras, 5 tributarias, 6 de utilidad.
- Ejecución en servidor con validación Zod, resolución de parámetros por fecha y
  bloqueo honesto cuando falta un valor verificado.
- Página individual con formulario, resultado, desglose, gráficos, copiar,
  imprimir/PDF, compartir, fórmulas, ejemplos, FAQ, fuentes y relacionadas.
- Parámetros legales 2024–2026 verificados con fuente oficial (40 versiones
  verificadas; 4 pendientes documentadas).

### Fase 4 — Panel y CMS 🟡
- Dashboard con métricas reales, CRUD de calculadoras, categorías, parámetros
  legales, usuarios/roles, configuración, auditoría, indicadores y respaldos.
- CMS editorial (artículos con Tiptap, revisiones, programación, multimedia,
  páginas, menús, redirecciones, comentarios) en cierre.

### Fase 5 — IA 🟡
- Adaptador DeepSeek server-only, API key cifrada, cola PostgreSQL, worker con
  claim atómico, presupuestos, plantillas y AI Studio.
- **Bloqueada**: sin API key válida no se realizan llamadas reales (el panel y el
  worker lo muestran explícitamente).

### Fase 6 — SEO, publicidad y analíticas 🟡
- Sitemap y robots dinámicos, JSON-LD, redirecciones 301/302, canonicals,
  noindex de rutas privadas.
- Analítica interna con allowlist de campos (sin datos financieros).
- AdSense configurable y **desactivado**; falta CMP certificada y publisher real.
- GA4 y Search Console sin credenciales: interfaz de configuración y estado
  explícito, sin datos simulados.

### Fase 7 — Pruebas y rendimiento 🟡
- Más de 800 pruebas unitarias en verde (fórmulas, parámetros históricos,
  redondeo, RBAC, 2FA, adaptador IA con servidor de prueba, respaldos, búsqueda).
- **38 pruebas e2e** con Playwright en verde, axe sin violaciones serious/critical
  y Core Web Vitals medidas (LCP 156/196 ms, CLS 0.0000).

### Fase 7b — Descubrimiento y producto ampliado ✅
- **Búsqueda avanzada**: sin tildes, sinónimos, índice unificado
  (calculadoras, categorías, artículos y páginas), ranking y autocompletado con
  teclado + `Ctrl/⌘ K`.
- **Valores legales por año**: 8 conceptos × años verificados, con norma y fuente.
- **Compartir cálculo por URL** sin almacenar datos en el servidor.
- **PWA instalable con cálculo offline**: los motores deterministas se ejecutan
  en el dispositivo cuando falla la red.

### Fase 8 — Despliegue ✅/⚠️
- Dockerfile multistage, Compose (app, db, worker), healthchecks, volúmenes.
- Respaldos reales ejecutados y restauración verificada con `pg_restore --list`.
- **No verificado**: construcción de la imagen y arranque de contenedores (Docker
  no está instalado en la máquina de desarrollo). Los comandos para completar la
  verificación están en `docs/DEPLOYMENT.md`.

## Pendientes conocidos (no bloqueantes del desarrollo)

1. **Credenciales**: API key de DeepSeek, publisher de AdSense, GA4, Search
   Console y SMTP. Todo está implementado y desactivado con estado visible.
2. **Datos pendientes de verificación**: UVT 2024 y tres recargos/horas extra
   dominicales (documentados en `docs/LEGAL-PARAMS.md`). Las calculadoras que los
   necesitan se bloquean para esos periodos.
3. **Legal**: los textos institucionales son borradores operativos y requieren
   revisión jurídica antes de producción.
4. **Contenido**: el blog arranca con dos artículos reales; el resto del contenido
   editorial es trabajo de redacción/aprobación humana.
5. **Infraestructura**: validar Docker, HTTPS, CMP certificada y copia externa de
   respaldos en el entorno real.
