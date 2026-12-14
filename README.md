# CalculaCO

**Calcula fácil. Decide mejor.**

Plataforma de calculadoras laborales, financieras, tributarias y de utilidad para
Colombia. Incluye calculadoras con motores de cálculo verificables, un CMS para
artículos y calculadoras, parámetros legales versionados, panel administrativo con
RBAC y un worker de IA que **solo redacta borradores sujetos a aprobación humana**.

- Next.js **16.5** (App Router, Turbopack, `output: "standalone"`).
- React **19**, TypeScript strict, Tailwind CSS **4**.
- Prisma **6.19** + PostgreSQL **16**.
- Auth.js **5** (beta), sesiones JWT con registro de sesiones, 2FA TOTP y RBAC.
- pnpm **11**, Node.js **22+** (el equipo usa Node 26 en desarrollo).

> **Estado de la entrega de despliegue.** Los archivos `Dockerfile`,
> `docker-compose.yml` y `.dockerignore` se entregan **validados por inspección,
> no construidos**: Docker no está instalado en la máquina de desarrollo. Los
> scripts de respaldo y restauración sí se ejecutaron realmente contra PostgreSQL
> 16 local; la evidencia está en [docs/BACKUPS.md](docs/BACKUPS.md). Los
> pendientes de verificación están en [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#no-verificado-en-esta-máquina-sin-docker).

## Requisitos

| Requisito | Versión mínima | Notas |
| --- | --- | --- |
| Node.js | 22 LTS o superior | Desarrollo local probado con Node 26. |
| pnpm | 11 (Corepack) | `corepack enable` activa la versión fijada en `packageManager`. |
| PostgreSQL | 16 | Local en `127.0.0.1:5432`; bases `calculaco_dev` y `calculaco_test`. |
| Docker + Compose | Opcional | Solo para despliegue; **no instalado** en la máquina de desarrollo. |
| pg_dump / pg_restore | PostgreSQL 16 | Necesarios para respaldos/restauración (`PG_DUMP_BIN`/`PG_RESTORE_BIN`). |

> El puerto **3000** está ocupado por otro proyecto local: CalculaCO usa el
> **3200** en desarrollo y producción local, y **3201** para Playwright.

## Instalación local

```bash
# 1. Dependencias (no ejecutar `pnpm add`: las versiones están fijadas)
corepack enable
pnpm install

# 2. Variables de entorno: genera .env con secretos aleatorios y escribe las
#    credenciales de desarrollo en .dev-admin.txt (ambos ignorados por git).
pnpm env:init
#    Alternativa manual: copiar .env.example a .env y completar los valores.

# 3. Base de datos (PostgreSQL 16 ya debe estar en marcha)
pnpm db:migrate   # prisma migrate dev (desarrollo)
pnpm db:seed      # roles, permisos, catálogo, páginas, menús y datos base

# 4. Primer superadministrador (lee ADMIN_EMAIL/ADMIN_PASSWORD o usa --email/--password)
pnpm admin:create

# 5. Servidor de desarrollo
pnpm dev          # http://localhost:3200
```

El seed es idempotente: se puede ejecutar varias veces sin duplicar registros ni
sobrescribir contraseñas existentes.

### Crear el primer superadministrador

`scripts/create-admin.ts` es el único camino previsto para crear el primer
SUPERADMIN de forma segura:

```bash
# Con variables de entorno (recomendado en producción):
ADMIN_EMAIL=admin@ejemplo.co ADMIN_PASSWORD='una-clave-larga-y-unica' pnpm admin:create

# Con argumentos (la clave queda visible en el historial del shell: evitarlo en producción):
pnpm admin:create --email admin@ejemplo.co --password 'una-clave-larga-y-unica' --name 'Administrador'
```

Reglas que aplica el script:

- Correo válido y contraseña de **12 a 128 caracteres**, distinta del correo.
- Si falta `ADMIN_EMAIL`/`ADMIN_PASSWORD` (o `--email`/`--password`) falla con un
  mensaje claro; **no hay credenciales por defecto**.
- Si ya existe un usuario con ese correo, **falla y no lo modifica**.
- Hashea con bcrypt (12 rondas) usando `lib/crypto.ts` y asigna el rol
  `SUPERADMIN`. **Nunca imprime ni registra la contraseña.**

### Base de datos de pruebas

`TEST_DATABASE_URL` apunta a `calculaco_test`, usada por Playwright. Se puede
reiniciar con `pnpm db:reset` (destructivo) o aplicar migraciones con
`pnpm db:deploy` contra la URL de pruebas.

## Estructura de carpetas

```
app/            Rutas del App Router (páginas, layouts, route handlers)
calculators/    Motores de cálculo puros (sin Next, sin Prisma, sin IA)
components/     Componentes de UI reutilizables (shadcn/Radix + Tailwind)
docs/           Documentación técnica: despliegue, respaldos, parámetros legales
features/       Composición de UI por dominio (calculadoras, CMS, panel)
lib/            Utilidades de servidor: env, crypto, db, logger, permisos, fechas, dinero
prisma/         schema.prisma, migraciones y seed
repositories/   Acceso a datos aislado sobre Prisma
scripts/        Scripts operativos: respaldo, restauración, creación de admin, entorno
services/       Lógica de negocio entre features y repositories
tests/          Pruebas unitarias (`tests/unit`) y e2e (`tests/e2e`)
types/          Tipos compartidos
worker/         Worker de IA (cola de trabajos; se ejecuta con `pnpm worker`)
storage/        Datos locales (media y respaldos); ignorado por git, nunca servido desde public/
```

Capas: `app/` → `features/` → `services/` → `repositories/` → Prisma. Ningún
componente importa Prisma y ninguna UI contiene fórmulas.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Servidor de desarrollo en el puerto 3200. |
| `pnpm build` | Compilación de producción (standalone, Turbopack). |
| `pnpm start` | Servidor de producción local en el puerto 3200. |
| `pnpm lint` | ESLint sobre todo el repositorio. |
| `pnpm typecheck` | `tsc --noEmit`. |
| `pnpm test` | Pruebas unitarias con Vitest. |
| `pnpm test:e2e` | Pruebas end-to-end con Playwright (puerto 3201). |
| `pnpm db:generate` | Genera el cliente Prisma. |
| `pnpm db:migrate` | Migraciones en desarrollo (`prisma migrate dev`). |
| `pnpm db:deploy` | Aplica migraciones en producción (`prisma migrate deploy`). |
| `pnpm db:seed` | Seed idempotente de datos base. |
| `pnpm db:reset` | Reinicia la base de desarrollo (destructivo). |
| `pnpm db:studio` | Prisma Studio. |
| `pnpm worker` | Worker de IA (`tsx worker/index.ts`). |
| `pnpm admin:create` | Crea el primer superadministrador seguro. |
| `pnpm backup` | Respaldo real de PostgreSQL (`pg_dump` custom + gzip + SHA-256 + `BackupRecord`). |
| `pnpm restore` | Restauración protegida (`--yes`, checksum, `pg_restore`). |
| `pnpm env:init` | Genera `.env` local con secretos aleatorios (no en producción). |

### Respaldos y restauración

```bash
# Respaldo de la base de datos (por defecto retención de 14 días)
pnpm backup

# Retención explícita para esta ejecución (o BACKUP_RETENTION_DAYS en el entorno)
pnpm backup --retention 30

# Restauración: exige --yes y verifica el checksum SHA-256 registrado
pnpm restore --file storage/backups/calculaco_dev-20261204-042839-73a1aa.dump.gz --yes
```

Los respaldos se escriben en `BACKUP_ROOT` (por defecto `./storage/backups`),
**nunca dentro de `public/`**, y quedan registrados en la tabla `BackupRecord`
(RUNNING → COMPLETED/FAILED, tamaño en `sizeBytes`, checksum SHA-256). La
restauración se puede ensayar contra otra base con `--database-url`. Detalles,
política de retención y evidencia de las pruebas reales:
[docs/BACKUPS.md](docs/BACKUPS.md).

## Despliegue

- **Dokploy** (recomendado para producción): ver [docs/DOKPLOY.md](docs/DOKPLOY.md).
- **cPanel**: ver [docs/CPANEL.md](docs/CPANEL.md).
- Docker Compose local/VPS: docker compose up -d --build con docker-compose.yml.

### Docker Compose (recomendado)

`docker-compose.yml` define tres servicios:

- `db`: PostgreSQL 16 con volumen persistente y healthcheck `pg_isready`.
- `app`: imagen `runner` de Next.js standalone; al arrancar aplica
  `prisma migrate deploy` y sirve en el puerto 3000 (publicado como `${PORT}`).
- `worker`: misma fuente en la imagen `worker`; ejecuta `pnpm worker` y espera a
  que la base y la app estén sanas.

```bash
# En el servidor, dentro del proyecto:
cp .env.example .env      # completar secretos y añadir POSTGRES_DB/USER/PASSWORD
docker compose up -d --build
docker compose ps
docker compose exec worker pnpm admin:create
```

La guía completa (variables obligatorias, migraciones, worker, health checks,
HTTPS con nginx, rotación de claves y checklist) está en
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### VPS con systemd + nginx

Alternativa sin Docker: compilar en el servidor (`pnpm install && pnpm build`),
copiar `.next/standalone`, `.next/static`, `public/` y `prisma/`, aplicar
`prisma migrate deploy`, ejecutar `node .next/standalone/server.js` con systemd y
publicar con nginx + HTTPS. El ejemplo de unidad systemd y de configuración de
nginx está en [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#vps-con-systemd--nginx).

### EasyPanel / Dokploy / Coolify

Los tres paneles pueden desplegar la imagen del `Dockerfile` o el repositorio
directamente. Requisitos comunes: inyectar las variables del entorno, exponer el
puerto 3000, persistir los volúmenes de `storage/media` y `storage/backups` y
ejecutar el worker como proceso aparte. Las diferencias prácticas (build args,
migraciones automáticas, health checks y workers) se explican en
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#diferencias-entre-easypanel-dokploy-y-coolify).

## Verificación antes de entregar

```bash
pnpm exec tsc --noEmit          # errores propios = 0
pnpm exec eslint scripts tests # errores propios = 0
pnpm test                       # suites propias en verde
```

Las reglas de trabajo del proyecto (idioma, capas, secretos, accesibilidad y
convivencia en trabajo paralelo) están en [AGENTS.md](AGENTS.md).
