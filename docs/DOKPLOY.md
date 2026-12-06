# Despliegue en Dokploy

Guía para publicar CalculaCO en [Dokploy](https://dokploy.com) (PaaS self-hosted
con Docker + Traefik). El `Dockerfile` del repositorio es la fuente de verdad; la
configuración de Dokploy solo aporta variables de entorno, volúmenes y dominio.

> **Advertencia de verificación:** Docker no está instalado en la máquina de
> desarrollo, así que la imagen no se ha construido localmente. Los archivos se
> validaron por inspección y ejecutando el build de Next (`pnpm build`) sin base
> de datos, que es el punto crítico del build en contenedor. La primera
> construcción real debe revisarse en el servidor (ver "Solución de problemas").

## 1. Requisitos

- Dokploy instalado y accesible (HTTPS).
- Dominio con DNS apuntando al servidor (`calculaco.co` y `www`).
- Repositorio Git con acceso desde Dokploy (GitHub/GitLab o URL con token).
- PostgreSQL 16: se recomienda el **servicio de base de datos de Dokploy**.
- La imagen se construye en el servidor; no se sube desde local.

## 2. Arquitectura recomendada (2 aplicaciones + 1 base)

```
Internet → Traefik (Dokploy) → app (Next.js standalone, :3000)
                                      │
                                      └─→ PostgreSQL 16 (servicio Dokploy)
worker (IA, respaldos, indicadores) ──→ misma base y mismos volúmenes
```

El `build` de la imagen **no necesita base de datos**: la app se compila con
páginas vacías y al arrancar aplica migraciones y revalida (`/api/revalidate`)
para regenerar todo con datos reales.

## 3. Paso a paso (recomendado)

### 3.1 Crear la base de datos

1. Dokploy → **Create Project** → nombre `calculaco`.
2. En el proyecto → **Create Service → Database → PostgreSQL**.
3. Nombre del servicio: `db` (o `calculaco-db`). Guarda usuario, contraseña y
   base (`calculaco`). Dokploy muestra la **cadena de conexión interna**.
4. `DATABASE_URL` queda así (usa el host interno del servicio):

```
postgresql://<usuario>:<contraseña>@<servicio-db>:5432/calculaco?schema=public
```

### 3.2 Aplicación web

1. Proyecto → **Create Service → Application**.
2. **Source**: repositorio Git y rama (`main`).
3. **Build Type**: `Dockerfile`.
   - Dockerfile path: `Dockerfile`
   - Build context: `/`
   - **Build Stage**: `runner` (es la imagen por defecto; indicarlo explícitamente).
4. **Advanced → Build Args**: añadir obligatoriamente
   `NEXT_PUBLIC_SITE_URL=https://tu-dominio.com` (se incrusta en el bundle; si se
   omite, canonical/OG/sitemap apuntarán a `http://localhost:3200`).
5. **Environment**: pegar las variables de la tabla de §4.
6. **Mounts** (volúmenes persistentes):

| Nombre | Mount path |
|---|---|
| `calculaco-storage-media` | `/app/storage/media` |
| `calculaco-storage-backups` | `/app/storage/backups` |
| `calculaco-next-cache` | `/app/.next/cache` |

7. **Domains**: añadir `calculaco.co` y `www.calculaco.co` → contenedor `app`,
   puerto `3000`, HTTPS con Let's Encrypt.
8. **Health check**: path `/api/health`, puerto `3000` (la imagen también trae
   `HEALTHCHECK`).
9. **Deploy**.

### 3.3 Worker

1. En el mismo proyecto → **Create Service → Application** (segunda aplicación).
2. Mismo repositorio. **Build Type** `Dockerfile`, **Build Stage**: `worker`.
3. **Sin dominio** y **sin puerto público**.
4. **Environment**: mismas variables que la app (sobre todo `DATABASE_URL`,
   `AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `NEXT_PUBLIC_SITE_URL`).
5. **Mounts**: `calculaco-storage-media` y `calculaco-storage-backups` (los
   mismos volúmenes que la app).
6. **Command**: dejar el de la imagen
   (`sh -c "pnpm exec prisma migrate deploy && pnpm worker"`).
7. Deploy **después** de que la app esté sana (aplica migraciones; es
   idempotente).

### 3.4 Primer arranque

- El entrypoint de la app ejecuta `prisma migrate deploy`; si falla, no arranca.
- Si `REVALIDATE_SECRET` está definido, el contenedor espera `/api/health`, llama
  a `/api/revalidate` y precalienta `/`, `/calculadoras`, `/valores-legales`,
  `/blog` y `/sitemap.xml`.
- Crear el primer superadministrador (desde el contenedor de la app o el worker):

```bash
pnpm admin:create --email tu@correo.com --password "<contraseña fuerte>"
```

En Dokploy, usa la terminal del servicio (`Exec`/Terminal) para ejecutarlo.

- Entrar en `https://tu-dominio.com/admin`, enrolar 2FA y revisar
  **Configuración general**.

## 4. Variables de entorno

Obligatorias:

| Variable | Ejemplo / notas |
|---|---|
| `DATABASE_URL` | Cadena interna de Dokploy (host = servicio de base de datos) |
| `AUTH_SECRET` | 32+ caracteres aleatorios (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`) |
| `APP_ENCRYPTION_KEY` | base64 de 32 bytes (cifra API keys y secretos 2FA) |
| `NEXT_PUBLIC_SITE_URL` | `https://calculaco.co` — **también como Build Arg** |
| `REVALIDATE_SECRET` | Secreto largo; habilita `/api/revalidate` y la revalidación al arrancar |

Recomendadas:

| Variable | Valor |
|---|---|
| `AUTH_URL` | `https://calculaco.co` |
| `AUTH_TRUST_HOST` | `true` |
| `TZ` | `America/Bogota` |
| `MEDIA_ROOT` | `/app/storage/media` (la imagen ya lo define) |
| `BACKUP_ROOT` | `/app/storage/backups` (la imagen ya lo define) |
| `TRM_MAX_AGE_HOURS` | `6` |
| `INDICATOR_REFRESH_SECRET` | Secreto para `/api/indicators/refresh` |
| `AI_WORKER_CONCURRENCY` | `1` |

Opcionales (integración apagada si están vacías): `DEEPSEEK_API_KEY` (o configurar
desde `/admin/ia`), `SMTP_*`/`MAIL_*`, `GA4_MEASUREMENT_ID`, `ADSENSE_*`.

> **Nunca** subas `.env` al repositorio. Dokploy guarda las variables cifradas.

## 5. Alternativa: despliegue con Docker Compose

Si prefieres un único servicio de Compose:

1. Proyecto → **Create Service → Compose**.
2. Compose path: `docker-compose.dokploy.yml`.
3. Define las variables del proyecto (Dokploy las inyecta sin `env_file`).
4. Añade el dominio apuntando al servicio `app`, puerto `3000`.
5. Para incluir Postgres en el mismo Compose, añade el servicio `db` de
   `docker-compose.yml` y usa `db:5432` como host de `DATABASE_URL`.

## 6. Cron y mantenimiento

En Dokploy → **Schedules** (tarea programada) sobre el servicio **worker**:

| Tarea | Comando | Frecuencia |
|---|---|---|
| Respaldo de base de datos | `pnpm backup` | diaria (03:00) |
| Indicadores IPC/UVT | `node scripts/update-indicators.mjs` | mensual (día 6) |
| Refresco de TRM (opcional) | `curl -fsS -H "Authorization: Bearer $INDICATOR_REFRESH_SECRET" https://tu-dominio.com/api/indicators/refresh` | cada 6 h |

La TRM también se refresca sola al revalidarse la home (máximo cada 6 h con
tráfico). El worker incluye `pg_dump`/`pg_restore` y Python + openpyxl.

Restauración: ver `docs/BACKUPS.md`; ejecutar desde el worker para tener las
herramientas (`pnpm restore --file ... --yes`).

## 7. Escalado y advertencias

- **Una sola réplica** de la app mientras las migraciones se ejecuten en el
  arranque (dos réplicas podrían competir). Si escalas, mueve
  `prisma migrate deploy` a un job de despliegue y pon `SKIP_REVALIDATE=1` en las
  réplicas adicionales.
- El **caché ISR** vive en `/app/.next/cache`; el volumen evita perder páginas
  regeneradas en cada redeploy.
- Las imágenes compiladas en el servidor son para la arquitectura del servidor
  (x86_64 normalmente). `sharp` se instala con binarios precompilados.
- HTTPS y cabeceras: las gestiona Traefik + la app (`proxy.ts`).

## 8. Solución de problemas

| Síntoma | Causa / solución |
|---|---|
| Build falla con "Can't reach database server" | El build no debe tocar la base. Verifica que la imagen incluya `lib/build-safe.ts` (lecturas con `buildSafeRead`). No pases `DATABASE_URL` de producción como build arg salvo que quieras prerenderizar contenido real. |
| Primeras visitas muestran páginas vacías | Faltó `REVALIDATE_SECRET` o la revalidación. Ejecuta `POST /api/revalidate` con el secreto; después la home regenera en la siguiente petición. |
| Canonical/OG con `localhost:3200` | `NEXT_PUBLIC_SITE_URL` no se pasó como **build arg**: reconstruye con el valor correcto. |
| `prisma migrate deploy` falla | `DATABASE_URL` incorrecta o base inaccesible desde el contenedor. |
| Worker reinicia en bucle | Base no disponible o migraciones pendientes; revisa logs y el healthcheck `pgrep`. |
| Health check en `starting` | La app tarda en migrar/revalidar; `start-period` es 90 s. |
| Subida de medios falla | Volumen `/app/storage/media` no montado o sin permisos para el usuario `nextjs` (uid 1001). |
| Respaldos no aparecen | Se ejecutan en el worker y usan `/app/storage/backups`; comprueba que ambos servicios montan el mismo volumen. |
| Imágenes/JS 404 tras deploy | Se cambió `.next` con el contenedor viejo en caché: fuerza redeploy y limpia el CDN/proxy si existe. |

## 9. Checklist antes de publicar

- [ ] `DATABASE_URL`, `AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `REVALIDATE_SECRET` definidas.
- [ ] `NEXT_PUBLIC_SITE_URL` como **build arg** y en el entorno.
- [ ] Dominio con HTTPS activo y `AUTH_URL` igual al dominio.
- [ ] Migraciones aplicadas (log del entrypoint) y `/api/health` en 200.
- [ ] Superadministrador creado, 2FA enrolado y usuario de pruebas eliminado.
- [ ] Volúmenes de media, respaldos y caché ISR montados.
- [ ] Cron de respaldo diario y de indicadores mensual configurados.
- [ ] Revisar `docs/STATUS.md` (pendientes legales/editoriales) antes de abrir al público.
