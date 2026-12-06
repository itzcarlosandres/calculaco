# Estado del proyecto (2026-12-04)

Documento de transparencia: qué está terminado y **verificado**, qué está
bloqueado y por qué, y qué falta antes de una publicación real.

## 1. Resumen ejecutivo

CalculaCO es una aplicación Next.js 16 + PostgreSQL funcional que compila,
migra, siembra y arranca; sirve un sitio público con 38 calculadoras, un panel
administrativo con 21 secciones, un CMS editorial, una cola de IA con worker y la
infraestructura de despliegue y respaldos.

**Lo verificado en esta máquina:**

| Indicadores económicos | TRM **automática** (refresco al vuelo cada 6 h y endpoint de cron), IPC mensual/anual y UVT con fuente y fecha |
| Verificación | Resultado |
|---|---|
| `pnpm exec tsc --noEmit` | 0 errores |
| `pnpm exec eslint .` | 0 errores, 0 avisos |
| `pnpm exec vitest run` | **820 pruebas en 79 archivos, en verde** |
| `pnpm exec playwright test` | **40/40 en verde** (axe sin violaciones serious/critical) |
| Core Web Vitals medidas | LCP 156 ms (home) / 196 ms (calculadora); CLS 0.0000; INP aprox. 56 ms |
| `pnpm build` | exitoso; 90+ rutas (38 calculadoras y 27 páginas de valores legales prerenderizadas) |
| Servidor de producción (`next start` :3200) | home, blog, guías, categorías, búsqueda, páginas, contacto, calculadoras, sitemap y robots responden 200; `/admin` sin sesión responde 307 a `/login`; 404 correcta |
| Migraciones + seed | aplicadas sobre `calculaco_dev`; seed idempotente ejecutado varias veces |
| Respaldo y restauración | `pg_dump` real (58 KB, checksum verificado) y restauración con `pg_restore --list` (249 entradas) |
| Autenticación | login real contra la base de datos; sesión creada, revocable; 2FA TOTP validado con vectores RFC 6238 |
| Parámetros legales | 40 versiones verificadas con URL oficial; UVT 2026 = $52.374; 4 pendientes documentadas |

**Lo que NO se pudo verificar aquí** (ver §4): llamada real a DeepSeek, AdSense,
GA4, Search Console, SMTP y construcción/arranque de contenedores Docker.

## 2. Módulos terminados

### Site público
Home con hero, buscador, populares, categorías, recientes, indicadores
económicos (con estado «pendiente de actualización» cuando no hay valor
verificado), guías, FAQ y beneficios; 38 calculadoras en
`/calculadoras/{categoria}/{slug}` con resultado inicial renderizado en servidor,
desglose, gráficos, copiar/imprimir/PDF, compartir, fórmulas, ejemplos, FAQ,
fuentes, relacionadas y JSON-LD; blog con TOC y lectura estimada; guías;
buscador interno; páginas institucionales administrables; contacto; 404.

**Descubrimiento y producto ampliado:**
- **Búsqueda avanzada** sin tildes y con sinónimos («aguinaldo» → prima,
  «4x1000» → GMF), índice unificado de calculadoras, categorías, artículos y
  páginas, ranking y autocompletado con teclado y `Ctrl/⌘ K`.
- **Valores legales por año** (`/valores-legales`): salario mínimo, auxilio de
  transporte, UVT, jornada, recargos, IVA y GMF con valor vigente, histórico,
  norma y fuente oficial. Los años no verificados se declaran, no se estiman.
- **Compartir un cálculo por URL**: los datos viajan en el enlace y el resultado
  se recalcula en el servidor; no se almacena nada.
- **PWA instalable con cálculo offline**: service worker con caché de páginas,
  página `/offline` y ejecución local del motor cuando falla la red.

### Calculadoras
38 motores puros y deterministas con pruebas (laborales, financieras,
tributarias y de utilidad). Bloqueo honesto cuando falta un parámetro legal
verificado. Redondeo HALF_UP documentado. Aritmética decimal.

### Panel administrativo
Dashboard con métricas reales; CRUD de calculadoras (solo motores registrados),
categorías, parámetros legales con versionado y auditoría, indicadores,
usuarios/roles, configuración, auditoría, respaldos, SEO, publicidad, analíticas
y el CMS editorial completo (artículos con Tiptap, revisiones, programación,
papelera, multimedia con subida real, páginas, menús, redirecciones y
comentarios). Toda mutación valida permisos, valida con Zod, audita y revalida.

### IA
Adaptador DeepSeek server-only, API key cifrada, cola persistente con claim
atómico, worker con presupuesto y latido, AI Studio, generación masiva y
plantillas. La IA solo crea borradores.

### SEO, publicidad y analítica
Sitemap (58 URLs), robots configurable, JSON-LD, redirecciones 301/302 con
anti-bucle, canonicals, noindex de rutas privadas, AdSense y GA4 desactivados con
consentimiento implementado, analítica interna con allowlist que rechaza datos
financieros.

## 3. Estado de los parámetros legales

40 de 44 versiones verificadas (2024–2026) con fuente oficial. Pendientes
documentadas en `docs/LEGAL-PARAMS.md`:

| Clave | Vigencia | Causa |
|---|---|---|
| `uvt` | 2024 | La DIAN no publica el histórico; no se registró la cifra sin fuente oficial |
| `recargo-dominical-festivo` | 2024 → 30-jun-2025 | Texto anterior del CST no localizado en compilaciones oficiales |
| `hora-extra-dominical-diurna` | 2024 → vigente | La combinación de recargos no está fijada por una fuente oficial única |
| `hora-extra-dominical-nocturna` | 2024 → vigente | Igual, más el cambio de jornada nocturna de la Ley 2466 de 2025 |

Consecuencia: las herramientas que dependen de ellas se bloquean para esos
periodos. **No se entrega ninguna cifra estimada.**

## 4. Bloqueos por credenciales e infraestructura

| Integración | Estado | Qué falta |
|---|---|---|
| DeepSeek (IA) | Implementada y probada con servidor simulado | API key con saldo. La API responde 401/402. El panel muestra «no configurada» y el worker duerme |
| Google AdSense | Configurable, **apagado** | Cuenta aprobada, publisher ID, bloques y **CMP certificada** para EEE/Reino Unido |
| Google Analytics 4 | Configurable, **apagado** | `GA4_MEASUREMENT_ID` y consentimiento |
| Search Console | Verificación por metaetiqueta | Credenciales OAuth o cuenta de servicio para leer la API |
| Correo (SMTP) | Transporte `console` en desarrollo | `SMTP_HOST/PORT/USER/PASSWORD` para envíos reales (reset de contraseña, comentarios) |
| Docker / Dokploy | Dockerfile multistage y `docker-compose.dokploy.yml` listos; guía en `docs/DOKPLOY.md` | Docker no está instalado: no se ejecutó `docker build`. Sí se verificó el punto crítico: **el build funciona sin base de datos** (`lib/build-safe.ts`) y la revalidación/recalentado al arrancar |

## 5. Pendientes conocidos (no bloqueantes del desarrollo)

1. **Revisión legal**: los textos institucionales son borradores operativos;
   deben validarse con un abogado y adaptarse a la Ley 1581 de 2012.
2. **Contenido editorial**: el blog arranca con dos artículos reales; el resto es
   trabajo de redacción y aprobación humana.
3. **Consentimiento en contacto**: se exige en el formulario, pero
   `ContactMessage` no guarda evidencia de la autorización (recomendado para
   trazabilidad de la Ley 1581).
4. **Búsqueda sin tildes**: «liquidacion» no encuentra «liquidación». Requiere
   `unaccent` con migración.
5. **Matriz de roles**: es de solo lectura; la edición de permisos por rol no está
   implementada (los roles de sistema están sembrados).
6. **Precios de IA**: sin tarifas configuradas el costo estimado es 0 con aviso;
   el presupuesto no limita hasta que el operador configure tarifas.
7. **Respaldo de medios**: el script implementa `DATABASE`; `MEDIA`/`FULL` no
   están implementados y se rechazan con mensaje claro.
8. **Rate limiting** en memoria del proceso: suficiente para una instancia;
   requiere almacén compartido si se escala horizontalmente.
9. **2FA**: implementado y enrolable; no se fuerza el enrolamiento en el primer
   inicio de sesión (política recomendada, no aplicada).
10. **Docker**: validar build, healthchecks, `sharp` en musl y migraciones en el
    contenedor en un host con Docker (comandos en `docs/DEPLOYMENT.md`).

## 6. Pasos para una publicación real

1. Servidor con PostgreSQL 16 gestionado y `DATABASE_URL` de producción.
2. `AUTH_SECRET` y `APP_ENCRYPTION_KEY` nuevas (32 bytes) y dominio HTTPS en
   `AUTH_URL` / `NEXT_PUBLIC_SITE_URL`.
3. `prisma migrate deploy` + `seed` sin usuarios de prueba (`SEED_TEST_ADMIN=false`)
   + `pnpm admin:create` y enrolamiento de 2FA.
4. Completar la verificación legal de los textos y de los parámetros pendientes.
5. Configurar SMTP, AdSense (con CMP certificada) y GA4 solo tras aprobar
   consentimiento.
6. Validar Docker/HTTPS y programar respaldos verificados fuera del servidor.
7. Enviar `sitemap.xml` a Search Console y verificar indexación.
8. Ejecutar `pnpm verify` y `pnpm test:e2e` como puerta antes de cada despliegue.
