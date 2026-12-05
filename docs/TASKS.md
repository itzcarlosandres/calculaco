# Registro de tareas y criterios de aceptación

Estado al **2026-12-04**. Cada módulo se cerró contra criterios verificables; la
columna «Evidencia» describe lo que se comprobó realmente.

## 1. Tablero de trabajo

| ID | Módulo | Estado | Evidencia |
|---|---|---|---|
| task-1 | Parámetros legales 2024–2026 verificados | ✅ | 40 versiones VERIFIED con URL oficial + referencia normativa; 4 pendientes documentadas en `docs/LEGAL-PARAMS.md` |
| task-2 | Autenticación, RBAC, 2FA y seguridad | ✅ | 78 pruebas; login real contra BD; TOTP con vectores RFC 6238; sesiones revocables |
| task-3 | Design system y shell público | ✅ | 29 primitivas accesibles, tokens, dark mode, smoke de `/` y 404 |
| task-4 | Panel administrativo (núcleo) | ✅ | 21 secciones, dashboard con datos reales, CRUD y auditoría transaccional; 78 pruebas |
| task-5 | DeepSeek + cola + AI Studio | ✅ (bloqueado por credenciales) | 75 pruebas; adaptador probado con servidor HTTP local; worker con latido y claim atómico verificado contra PostgreSQL |
| task-6 | Calculadoras laborales A (8) | ✅ | 91 pruebas |
| task-7 | Calculadoras financieras (11) | ✅ | 100 pruebas |
| task-8 | Herramientas generales (6) | ✅ | 58 pruebas; festivos 2025/2026 exactos |
| task-9 | Calculadoras tributarias (5) | ✅ | 34 pruebas; retención bloqueada a propósito |
| task-10 | SEO técnico, AdSense y analíticas | ✅ | 68 pruebas; sitemap de 58 URLs; redirecciones 301/302 verificadas; analítica rechaza datos financieros |
| task-11 | Docker, respaldos y despliegue | ✅ (Docker no ejecutado) | Respaldo real + restauración verificados; 29 pruebas |
| task-12 | QA: e2e, accesibilidad y rendimiento | ✅ | **30/30 e2e**; 0 violaciones serious/critical; LCP 156/196 ms, CLS 0.0 |
| task-13 | Páginas públicas de contenido | ✅ | Home, blog, guías, categorías, búsqueda, institucionales con datos de BD y 404 reales |
| task-14 | Calculadoras laborales B (7) | ✅ | 78 pruebas |
| task-15 | CMS editorial | ✅ | Tiptap diferido, subida real de medios, versiones, programación y papelera; 78 pruebas |

## 2. Criterios de aceptación por área

### Fundaciones
- [x] `next build` compila y prerenderiza 68 rutas.
- [x] Migraciones aplicadas en PostgreSQL real; seed idempotente.
- [x] TypeScript strict sin errores; ESLint sin errores ni avisos.
- [x] `AGENTS.md` y documentación técnica completa.

### Calculadoras
- [x] 38 motores registrados, slugs y claves únicos (prueba de contrato).
- [x] Cada motor con campos, esquema Zod, fórmulas, ejemplos, 3+ FAQ y fuentes.
- [x] Bloqueo si un parámetro obligatorio falta o está pendiente.
- [x] Redondeo HALF_UP probado con medio peso.
- [x] Página con resultado inicial en servidor, desglose, gráficos, copiar/imprimir/PDF, compartir, relacionadas y JSON-LD.
- [x] Recálculo sin recarga mediante Server Action (e2e: 119.000 → 238.000).
- [x] Ningún dato introducido por el usuario se almacena.

### Parámetros legales
- [x] Versionado por vigencia con fuente, referencia y fecha de verificación.
- [x] Resolución histórica por fecha probada por integración.
- [x] UVT 2024 y recargos pendientes: la herramienta se bloquea, no estima.
- [x] Cada cambio administrativo genera versión + auditoría en transacción.

### Seguridad
- [x] bcrypt coste 12; cookies HttpOnly/SameSite; `Secure` en producción.
- [x] 2FA TOTP con códigos de recuperación de un solo uso.
- [x] RBAC aplicado en servidor (35 permisos, 5 roles) y verificado con EDITOR/SUPERADMIN en e2e.
- [x] `/admin` sin sesión → 307 a `/login?next=…`.
- [x] Cabeceras de seguridad y CSP con nonce en el panel verificadas por e2e.
- [x] Sin secretos versionados (el escáner comprueba `git ls-files`).

### Panel y CMS
- [x] Dashboard sin métricas ficticias.
- [x] `engineKey` restringido al catálogo registrado.
- [x] Auditoría en cada mutación y revalidación de rutas públicas.
- [x] Tiptap cargado en cliente y HTML saneado antes de guardar.

### IA
- [x] API key cifrada y enmascarada; nunca enviada al cliente.
- [x] Cola PostgreSQL con claim atómico, reintentos, cancelación y deduplicación.
- [x] Presupuesto aplicado antes de ejecutar.
- [x] La IA solo crea borradores (`PENDING_REVIEW`).
- [ ] Llamada real a DeepSeek — **bloqueada por falta de API key**.

### SEO y publicidad
- [x] Sitemap y robots dinámicos, JSON-LD, redirecciones con anti-bucle.
- [x] AdSense y GA4 apagados, con consentimiento y espacio reservado.
- [ ] Publisher ID, CMP certificada, GA4 y Search Console — **pendientes de credenciales**.

### Pruebas y rendimiento
- [x] 783 pruebas unitarias/integración y 30 e2e en verde.
- [x] axe-core sin violaciones serious/critical.
- [x] LCP 156 ms (home) / 196 ms (calculadora); CLS 0.0000.

### Despliegue
- [x] Dockerfile multistage, Compose con healthchecks y volúmenes.
- [x] Respaldo/restauración ejecutados con checksum verificado.
- [ ] `docker build`/`compose up` — **no ejecutado** (Docker ausente).
- [ ] HTTPS, CMP y copia externa de respaldos — pendientes de infraestructura.

## 3. Incidencias encontradas y corregidas durante la integración

| Incidencia | Impacto | Corrección |
|---|---|---|
| `requireAdminPermission` no hacía `await forbidden()` | Un rol sin permiso veía la sección por URL directa | `await` añadido; verificado con EDITOR → `/admin/sin-permiso` |
| `tailwind-merge` desconocía `text-body`/`text-small` | Eliminaba `text-primary-foreground` en botones → contraste 3.45:1 | `extendTailwindMerge` con los tamaños tipográficos; contraste correcto |
| `aria-label` del logo no coincidía con el texto visible | axe `label-content-name-mismatch` (serious) | Etiquetas eliminadas en header, footer y shell del panel |
| `FormField` clonaba `id`/`aria-*` sobre un `div` contenedor | `aria-required` inválido + `id` duplicado (critical) | Marcado explícito en el campo de calculadora |
| `forbidden()` no se esperaba en otros sitios | Riesgo teórico | Auditados los 15 usos; todos los demás ya usaban `await` |
