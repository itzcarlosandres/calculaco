# Despliegue de CalculaCO

Guía operativa para llevar CalculaCO a producción. Cubre la imagen Docker, Docker
Compose, un VPS con systemd + nginx y las diferencias entre paneles de despliegue.

> **Advertencia de verificación.** Docker **no está instalado** en la máquina de
> desarrollo de este proyecto. Los archivos `Dockerfile`, `docker-compose.yml` y
> `.dockerignore`, así como los ejemplos de systemd/nginx, se entregaron
> **validados por inspección**, no ejecutados. Lo que sí se probó realmente
> (respaldo, restauración, checksum, creación de superadministrador y pruebas
> unitarias) se detalla en la última sección de este documento y en
> [BACKUPS.md](BACKUPS.md).

## Arquitectura de despliegue

> **cPanel**: guía dedicada en [docs/CPANEL.md](./CPANEL.md) (build sin variables, arranque, migraciones y revalidación).
>
> **Dokploy**: guía dedicada paso a paso en [docs/DOKPLOY.md](./DOKPLOY.md)
> (aplicación web + worker + base de datos, volúmenes, dominio, cron y
> comprobación de despliegue). También existe docker-compose.dokploy.yml como
> alternativa de despliegue por Compose.

```
Internet
   │  HTTPS (443)
   ▼
nginx / Caddy / proxy del panel
   │  HTTP interno
   ▼
app (Next.js standalone, :3000) ──────► db (PostgreSQL 16, :5432)
   │                                        ▲
   │  storage/media (volumen)               │
   │  storage/backups (volumen)             │
   ▼                                        │
worker (pnpm worker, worker de IA) ─────────┘
```

- **app**: un solo proceso Node (`node server.js` del standalone). El entrypoint
  aplica `prisma migrate deploy` antes de arrancar.
- **worker**: proceso separado (`pnpm worker` → `tsx worker/index.ts`). No expone
  HTTP; procesa la cola de trabajos de IA y escribe un latido
  (`SiteSetting.worker.lastHeartbeatAt`) que consulta `/api/health`.
- **db**: PostgreSQL 16 con volumen persistente.
- **Volúmenes**: `storage/media` (archivos subidos, fuera de `public/`) y
  `storage/backups` (respaldos, **nunca** dentro de `public/`).
- **Migraciones**: las aplica el entrypoint de `app`; el `worker` espera a que
  `app` esté sana para no trabajar contra un esquema desactualizado.

## Variables obligatorias

`.env` nunca se versiona. La plantilla es `.env.example`; en Docker se carga con
`env_file: .env` y se sobrescribe lo necesario en `docker-compose.yml`.

| Variable | Obligatoria | Ámbito | Descripción |
| --- | --- | --- | --- |
| `POSTGRES_DB` | Sí (Docker) | `db` / Compose | Base de datos del contenedor. Añadirla a `.env` (no está en `.env.example`). |
| `POSTGRES_USER` | Sí (Docker) | `db` / Compose | Usuario de PostgreSQL. Añadirla a `.env`. |
| `POSTGRES_PASSWORD` | Sí (Docker) | `db` / Compose | Contraseña del usuario. Compose falla con un mensaje claro si falta. |
| `DATABASE_URL` | Sí (sin Docker) | app/worker/scripts | Cadena de conexión. **Dentro de Compose se construye con el host `db`** y se ignora el valor local de `.env`. |
| `AUTH_SECRET` | Sí | app/worker | Secreto de Auth.js, mínimo 32 caracteres (`lib/env.ts`). |
| `AUTH_URL` | Sí en producción | app | URL pública canónica, p. ej. `https://calculaco.example.com`. |
| `AUTH_TRUST_HOST` | Recomendada | app | `true` detrás de un proxy inverso. |
| `APP_ENCRYPTION_KEY` | Sí | app/worker | Clave AES-256-GCM en base64 de **32 bytes**; cifra API keys de IA y secretos TOTP. |
| `APP_ENCRYPTION_KEY_PREVIOUS` | Solo rotación | app/worker | Clave anterior mientras se re-cifran secretos (ver rotación). |
| `NEXT_PUBLIC_SITE_URL` | Sí | build + runtime | URL pública. **Se incrusta en el bundle en `next build`**: pasarla como build arg. |
| `NODE_ENV` | Sí | app | `production` en la imagen. |
| `PORT` | Sí | Compose | Puerto publicado en el host (`${PORT:-3000}:3000`). Dentro del contenedor es siempre 3000. |
| `TZ` | Recomendada | todos | `America/Bogota` (UTC−5, sin horario de verano). |
| `MEDIA_ROOT` | Recomendada | app/worker | `/app/storage/media` en Docker. |
| `BACKUP_ROOT` | Recomendada | worker/scripts | `/app/storage/backups` en Docker; fuera de `public/`. |
| `PG_DUMP_BIN` / `PG_RESTORE_BIN` | Sí para respaldos | scripts/worker | `pg_dump`/`pg_restore` (en el worker vienen de `postgresql-client`). |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | Solo `admin:create` | scripts | Creación del primer superadministrador. Retirarlas después. |
| `MAIL_TRANSPORT`, `MAIL_FROM`, `SMTP_*` | Opcional | app | Recuperación de contraseña. `console` en desarrollo. |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL` | Opcional | app/worker | Aprovisionamiento inicial. La clave real se configura desde `/admin/ia` y se guarda cifrada. |
| `GA4_MEASUREMENT_ID`, `ADSENSE_*` | Opcional | app | Integraciones desactivadas hasta tener credenciales reales. |

Generar secretos:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"  # AUTH_SECRET / APP_ENCRYPTION_KEY
```

## Construcción de la imagen

El build **no necesita base de datos**: 
ext build tolera la ausencia de
PostgreSQL mediante lib/build-safe.ts (las páginas se generan vacías). Al
arrancar, el entrypoint aplica migraciones y llama a /api/revalidate para
regenerar el contenido real. Evidence: DATABASE_URL inalcanzable → pnpm build
termina en verde (contrastado en docs/TESTING.md).

```bash
# Imagen de la aplicación (stage runner)
docker build --target runner \
  --build-arg NEXT_PUBLIC_SITE_URL=https://calculaco.example.com \
  -t calculaco-app:latest .

# Con Compose (construye app y worker con los args de docker-compose.yml)
docker compose build
```

Argumentos de build:

| Argumento | Por defecto | Uso |
| --- | --- | --- |
| `NODE_VERSION` | `22` | Versión de `node:<N>-alpine`. |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3200` | **Debe ser la URL pública real**: se incrusta en el bundle. |
| `DATABASE_URL` | placeholder de build | Solo permite que `prisma generate`/`lib/env.ts` funcionen en el build; **no se usa en runtime**. |
| `AUTH_SECRET` | placeholder de build | Igual: valor de compilación, no secreto real. |
| `APP_ENCRYPTION_KEY` | placeholder de build | Igual. |

Notas de la imagen:

- Etapas: `base` (node:22-alpine + `libc6-compat` + usuario no root `nextjs`),
  `deps` (Corepack + `pnpm install --frozen-lockfile`), `builder`
  (`prisma generate` + `next build`), `runner` (artefactos standalone),
  `worker` (fuente + dependencias para `pnpm worker`).
- No se copia `.env`, `storage/` ni credenciales: `.dockerignore` los excluye y
  el builder borra cualquier `.env` residual del standalone.
- `sharp` viaja dentro de `.next/standalone` (trazado por Next); no se instala
  `libvips` del sistema.
- El runner instala **Prisma CLI global** con la versión exacta de
  `devDependencies.prisma` para `prisma migrate deploy`; la imagen necesita red
  durante el build (para pnpm y para esa instalación).
- El worker incluye `postgresql-client` para ejecutar `pnpm backup` /
  `pnpm restore` dentro del contenedor.

## Migraciones

- En Docker: el entrypoint (`scripts/docker-entrypoint.sh`) ejecuta
  `prisma migrate deploy` **antes** de `node server.js`. Si una migración falla,
  el contenedor no arranca (fallo visible en `docker compose logs app`).
- Fuera de Docker: `pnpm db:deploy` (nunca `prisma migrate dev` en producción).
- Antes de migrar: ejecutar un respaldo (`pnpm backup`) y verificar que
  `BackupRecord.status = COMPLETED`.
- No editar migraciones ya aplicadas ni `prisma/schema.prisma` en el servidor.

```bash
docker compose logs -f app | grep -i migrate
docker compose exec app prisma migrate status   # diagnóstico
```

## Worker de IA

```bash
docker compose up -d worker
docker compose logs -f worker
```

- Comando del servicio: `pnpm worker` (`worker/index.ts`, creado por el
  workstream de IA). Requiere las mismas variables que `app` (base de datos,
  cifrado, correo) más la configuración del proveedor.
- La API key de DeepSeek se configura en `/admin/ia` y se guarda **cifrada** en la
  base de datos; no es necesario ponerla en `.env`.
- El worker publica un latido que `/api/health` consulta; si no hay latido
  reciente, la salud responde `worker: "sin-latido"` pero la app sigue en 200.
  Esto permite monitorizar el worker sin acoplar su reinicio al de la web.
- Mantener **una sola instancia** del worker hasta revisar la semántica de la cola
  (`dedupeKey` evita duplicados, no implementa bloqueo distribuido).
- Reinicio: `restart: unless-stopped`; el healthcheck del servicio comprueba que
  el proceso `worker/index.ts` siga vivo.

## Indicadores económicos (TRM automática)

La TRM se refresca sola al cargar la home (si el dato tiene más de
`TRM_MAX_AGE_HOURS`, 6 h por defecto) y al ejecutar `pnpm indicators:update` para
IPC/UVT. Para que el refresco sea determinista aunque no haya tráfico, programa
una llamada autenticada:

```bash
# Variables necesarias en el entorno del contenedor:
#   INDICATOR_REFRESH_SECRET=<secreto-largo>
#   TRM_MAX_AGE_HOURS=6
curl -fsS -X POST "https://tu-dominio/api/indicators/refresh?force=1" \
  -H "Authorization: Bearer $INDICATOR_REFRESH_SECRET"
```

- `GET /api/indicators/refresh` refresca solo si el dato está vencido.
- `POST ...?force=1` consulta la fuente siempre.
- Sin `INDICATOR_REFRESH_SECRET` el endpoint responde 503 (deshabilitado).
- La respuesta incluye el estado (`updated`, `fresh`, `failed`) y si se revalidó
  la home. Las actualizaciones quedan en `AuditLog`.

Programación recomendada: IPC/UVT una vez al mes (`pnpm indicators:update`) y
TRM cada 6–12 horas (cron externo o el propio ISR con tráfico).

## Health checks
| Comprobación | Implementación |
| --- | --- |
| App viva y con base de datos | `GET /api/health` → 200 si `SELECT 1` funciona; 503 si la base no responde. |
| Worker con latido | Mismo endpoint; campo `worker` / `workerLastHeartbeatAt`. |
| App (Docker) | `HEALTHCHECK` del Dockerfile y `healthcheck` de Compose: `fetch('/api/health')`. |
| PostgreSQL | `pg_isready -U $POSTGRES_USER -d $POSTGRES_DB -h 127.0.0.1`. |
| Worker | `pgrep -f 'worker/index.ts'` en Compose. |

```bash
docker compose ps                       # columnas de salud
docker inspect --format '{{.State.Health.Status}}' calculaco-app
curl -fsS http://127.0.0.1:3000/api/health
```

Si `/api/health` responde 503, revisar `DATABASE_URL`, que `db` esté sana y los
logs de la app. Un 200 con `worker: "sin-latido"` indica que la web está bien y
el worker está detenido o atascado.

## Respaldos y restauración

El respaldo real usa `pg_dump` (formato custom), compresión gzip, checksum
SHA-256, registro en `BackupRecord` y retención configurable. En Docker se ejecuta
desde el servicio `worker` (tiene los scripts y `postgresql-client`):

```bash
# Respaldo con retención de 14 días (BACKUP_RETENTION_DAYS o --retention)
docker compose exec worker pnpm backup

# Alternativa si el worker está detenido: contenedor efímero con sus volúmenes
docker compose run --rm worker pnpm backup

# Consultar el registro de respaldos desde el contenedor de la base
docker compose exec db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c 'select filename, status, "sizeBytes", checksum from "BackupRecord" order by "createdAt" desc;'

# Copiar respaldos fuera del servidor (obligatorio para recuperación ante desastre)
docker compose cp worker:/app/storage/backups ./copias-locales/
```

Restauración (siempre ensayar primero contra una base desechable):

```bash
docker compose exec worker pnpm restore \
  --file calculaco_dev-20261204-042839-73a1aa.dump.gz \
  --yes \
  --database-url "postgresql://POSTGRES_USER:POSTGRES_PASSWORD@db:5432/calculaco_restore_test?schema=public"
```

Política de retención, verificación con `pg_restore --list`, evidencia de las
pruebas reales y procedimiento de recuperación paso a paso:
[BACKUPS.md](BACKUPS.md).

## Reverse proxy y HTTPS

Ejemplo de nginx (validar con `nginx -t` antes de recargar):

```nginx
server {
  listen 80;
  server_name calculaco.example.com www.calculaco.example.com;
  return 301 https://calculaco.example.com$request_uri;
}

server {
  listen 443 ssl http2;
  server_name calculaco.example.com www.calculaco.example.com;

  ssl_certificate     /etc/letsencrypt/live/calculaco.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/calculaco.example.com/privkey.pem;

  # Ajustar al límite de subida de media configurado en la aplicación.
  client_max_body_size 25m;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
    proxy_read_timeout 300s;
  }
}
```

Certificados con Certbot: `certbot --nginx -d calculaco.example.com -d www.calculaco.example.com`.
Alternativa: Caddy (`reverse_proxy 127.0.0.1:3000`) gestiona HTTPS solo.

Checklist de proxy:

- `AUTH_URL` y `NEXT_PUBLIC_SITE_URL` deben usar exactamente el dominio HTTPS.
- `AUTH_TRUST_HOST=true` cuando Auth.js está detrás del proxy.
- No cachear `/api/`, `/admin/` ni respuestas de sesión en el proxy/CDN.
- El puerto 3000 no debe quedar expuesto a Internet; publicarlo solo en
  `127.0.0.1:3000` o dejar que Compose lo publique y el firewall lo bloquee.

## VPS con systemd + nginx

Alternativa sin Docker (ejemplo **no probado en esta máquina**):

```ini
# /etc/systemd/system/calculaco-web.service
[Unit]
Description=CalculaCO web (Next.js standalone)
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=calculaco
Group=calculaco
WorkingDirectory=/opt/calculaco
EnvironmentFile=/opt/calculaco/.env
Environment=NODE_ENV=production
Environment=PORT=3200
Environment=HOSTNAME=127.0.0.1
Environment=TZ=America/Bogota
# Migraciones antes de arrancar (requiere Prisma CLI en el PATH del usuario)
ExecStartPre=/usr/local/bin/prisma migrate deploy
ExecStart=/usr/bin/node /opt/calculaco/.next/standalone/server.js
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```ini
# /etc/systemd/system/calculaco-worker.service
[Unit]
Description=CalculaCO worker de IA
After=network.target postgresql.service calculaco-web.service

[Service]
Type=simple
User=calculaco
Group=calculaco
WorkingDirectory=/opt/calculaco
EnvironmentFile=/opt/calculaco/.env
Environment=NODE_ENV=production
Environment=TZ=America/Bogota
ExecStart=/usr/bin/pnpm worker
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Pasos:

1. Crear usuario sin login `calculaco`; instalar Node 22+, pnpm y PostgreSQL 16
   client (`pg_dump`/`pg_restore`).
2. Copiar el proyecto a `/opt/calculaco` con `pnpm install --frozen-lockfile` y
   `pnpm build` (o copiar los artefactos standalone desde la CI).
3. Crear `/opt/calculaco/.env` con permisos `600`.
4. Copiar `.next/static` dentro del standalone y `public/` junto a `server.js`
   (Next no lo hace solo).
5. `systemctl daemon-reload && systemctl enable --now calculaco-web calculaco-worker`.
6. Configurar nginx hacia `127.0.0.1:3200` y HTTPS.

Si solo se copian los artefactos standalone, `prisma` no estará en
`node_modules`: instalar el CLI global con la misma versión del proyecto
(`npm i -g prisma@6.19.3`) o ejecutar las migraciones desde un checkout completo.

## Diferencias entre EasyPanel, Dokploy y Coolify

| Tema | EasyPanel | Dokploy | Coolify |
| --- | --- | --- | --- |
| Modelo | Proyectos/servicios con build desde Git o Dockerfile. | Aplicaciones + bases de datos, Traefik integrado. | Recursos tipo "application" con buildpacks/Dockerfile y bases de datos. |
| Build args | Se definen en la pestaña de build del servicio; hay que declarar `NEXT_PUBLIC_SITE_URL`. | Variables de build separadas de las de runtime. | Build variables separadas; útil para `NEXT_PUBLIC_SITE_URL`. |
| Migraciones | Ejecutar el entrypoint de la imagen o un comando de release; no hay hook universal. | Comando de pre-deploy opcional. | Pre-deployment command opcional. |
| Worker | Crear un **segundo servicio** con el mismo repositorio y comando `pnpm worker`. | Segundo servicio con el mismo build y comando `pnpm worker`. | Segundo recurso o proceso worker (`pnpm worker`). |
| Volúmenes | Volúmenes persistentes por servicio. | Volúmenes persistentes por servicio. | Volúmenes persistentes por recurso. |
| Health checks | Se configuran en el servicio (HTTP o TCP). | Health check por aplicación. | Health check por aplicación. |
| PostgreSQL 16 | Servicio de base de datos administrado por el panel; versión seleccionable. | Servicio de base de datos administrado. | Servicio de base de datos administrado. |

Recomendaciones comunes a los tres:

- Usar la imagen del `Dockerfile` (`target: runner` para web, `target: worker`
  para el worker) en lugar de un buildpack automático.
- Inyectar las variables de la tabla superior como secretos del panel.
- Publicar **solo** el puerto 3000; TLS lo termina el panel.
- Persistir `storage/media` y `storage/backups` en volúmenes del panel.
- No ejecutar `pnpm env:init` ni `prisma migrate dev` en producción.
- Programar el respaldo (`docker compose exec worker pnpm backup` equivalente)
  y copiar los archivos fuera del servidor.

## Rotación de `APP_ENCRYPTION_KEY`

`APP_ENCRYPTION_KEY` cifra en reposo las API keys de IA y los secretos TOTP
(`lib/crypto.ts`, AES-256-GCM). Rotarla **no requiere re-desplegar datos**, pero
sí conservar temporalmente la clave anterior.

1. Ejecutar y verificar un respaldo (`pnpm backup`).
2. Generar la clave nueva:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
3. En `.env`: mover el valor actual a `APP_ENCRYPTION_KEY_PREVIOUS` y poner la
   nueva en `APP_ENCRYPTION_KEY`.
4. Reiniciar `app` y `worker`. `decryptSecret` intenta primero la clave actual y
   luego la anterior, así que los secretos antiguos siguen descifrándose.
5. Re-cifrar los secretos con la clave nueva:
   - API key de IA: volver a guardarla desde `/admin/ia` (se cifra con la actual).
   - Secretos TOTP: **no existe todavía un script de re-cifrado masivo**. Mientras
     `APP_ENCRYPTION_KEY_PREVIOUS` siga configurada, el 2FA sigue funcionando; el
     paso a la clave nueva requiere re-enrolamiento de 2FA o un script pendiente.
6. Verificar que no aparezcan errores "No fue posible descifrar el secreto" en los
   logs y que el panel de IA muestre las claves configuradas.
7. Cuando todos los secretos estén re-cifrados, vaciar
   `APP_ENCRYPTION_KEY_PREVIOUS` y reiniciar.

**Nunca** perder ambas claves: las API keys se pueden volver a introducir, pero
los secretos TOTP no se pueden recuperar sin los códigos de recuperación o un
nuevo enrolamiento.

## Checklist del primer despliegue

- [ ] PostgreSQL 16 disponible y con credenciales fuertes.
- [ ] `.env` completo: `POSTGRES_*`, `DATABASE_URL` (si aplica), `AUTH_SECRET`,
      `AUTH_URL`, `APP_ENCRYPTION_KEY`, `NEXT_PUBLIC_SITE_URL`, `TZ`.
- [ ] Secretos generados con `randomBytes(32)`; `.env` con permisos `600`.
- [ ] `NEXT_PUBLIC_SITE_URL` y `AUTH_URL` con el dominio HTTPS definitivo.
- [ ] Build con `--build-arg NEXT_PUBLIC_SITE_URL=...`.
- [ ] `docker compose config` sin errores y sin secretos impresos.
- [ ] `docker compose up -d --build`; `db` sana antes de `app`.
- [ ] Logs de `app` muestran migraciones aplicadas y servidor escuchando.
- [ ] `curl -fsS http://127.0.0.1:3000/api/health` → 200.
- [ ] `pnpm admin:create` ejecutado con variables de entorno; contraseña guardada
      en un gestor de secretos.
- [ ] Login probado (incluido 2FA si se activa) y panel `/admin` accesible.
- [ ] `worker` arrancado; `/api/health` reporta latido del worker.
- [ ] Respaldo ejecutado y verificado con `pg_restore --list` (ver BACKUPS.md).
- [ ] Restauración ensayada en una base separada.
- [ ] Copia de respaldos fuera del servidor (almacenamiento externo).
- [ ] nginx/Caddy con HTTPS y `AUTH_TRUST_HOST=true`.
- [ ] Firewall: solo 80/443 públicos; 3000 y 5432 cerrados.
- [ ] Monitoreo de `/api/health` y alertas de contenedor reiniciado.

## No verificado en esta máquina (sin Docker)

Docker no está instalado en la máquina de desarrollo. **No se ejecutó**:

- `docker build` / `docker buildx build` de las etapas `runner` y `worker`.
- `docker compose config` ni `docker compose up` (no se validó el parseo real de
  Compose, solo la revisión del YAML).
- El `HEALTHCHECK` del Dockerfile y los `healthcheck` de Compose dentro de un
  contenedor.
- Que `sharp` cargue desde `.next/standalone` en `linux-musl` y que
  `@prisma/client` quede trazado en el standalone (se verificó que el build
  local de Windows incluye `sharp` en `.next/standalone`, no el de Linux).
- El entrypoint ejecutando `prisma migrate deploy` dentro de la imagen.
- El stage `worker` ejecutando `pnpm worker` como usuario `nextjs` con Corepack.
- Los permisos de los volúmenes nombrados (`storage/media`, `storage/backups`)
  inicializados desde la imagen.
- `nginx -t`, la configuración de Certbot y las unidades systemd (solo revisión).
- La instalación global de Prisma CLI dentro del runner (requiere red en build).

**Sí verificado en esta máquina** (evidencia en [BACKUPS.md](BACKUPS.md)):

- `pnpm backup` real contra PostgreSQL 16 (`calculaco_dev`): archivo gzip de
  58.295 bytes, checksum SHA-256 `aebe4e00…f78f`, registro `BackupRecord`
  `COMPLETED` con `sizeBytes` y checksum.
- Verificación con `pg_restore --list`: 249 entradas de TOC / 245 líneas de
  archivo.
- `pnpm restore` real en una base desechable (`calculaco_restore_test`) con
  checksum verificado; se comprobó el contenido restaurado y luego se eliminó la
  base.
- Modo fallo del respaldo (pg_dump que termina con error): `BackupRecord` queda
  en `FAILED` con la nota del error y se elimina el archivo parcial.
- `pnpm admin:create` real (creación de `smoke.test@calculaco.local` con rol
  SUPERADMIN, bcrypt `$2b$12$`), y eliminación posterior del usuario con Prisma.
- `pnpm exec tsc --noEmit`, `pnpm exec eslint scripts tests` y
  `pnpm exec vitest run tests/unit/scripts/backup.test.ts` (29 pruebas).

Comandos para completar la verificación en un host con Docker:

```bash
docker compose config
docker compose build
docker compose up -d
docker compose ps
docker inspect --format '{{.State.Health.Status}}' calculaco-app calculaco-db calculaco-worker
docker compose exec app node -e "require('sharp'); console.log('sharp ok')"
docker compose exec app node -e "require('@prisma/client'); console.log('prisma ok')"
docker compose exec worker pnpm backup
docker compose logs app worker
```
