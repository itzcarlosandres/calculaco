# Despliegue en cPanel

Guía para publicar CalculaCO en **cPanel** (Node.js Selector / Passenger o el
nuevo panel de despliegue con contenedor `node:22`). El repositorio ya está
preparado para compilar **sin variables de entorno**: el build no falla y el
runtime sí exige las credenciales reales.

## 1. Qué instala cPanel

1. Clona el repositorio en el directorio de la aplicación.
2. Ejecuta `pnpm install` (usa `pnpm-lock.yaml`; Node 22/26).
3. `prebuild` → `prisma generate` (necesario antes de compilar).
4. `build` → `next build` (Turbopack, salida `standalone`).

Si el panel ejecuta `npm run build` / `pnpm build`, los hooks anteriores se
aplican solos. No hace falta Docker ni Compose.

## 2. Variables de entorno (obligatorias)

Configúralas en **cPanel → Setup Node.js App → Environment Variables** (o en el
panel de despliegue). Son de **runtime**; el build ya no las necesita.

| Variable | Cómo obtenerla |
|---|---|
| `DATABASE_URL` | Cadena de PostgreSQL 16. En cPanel: `postgresql://usuario:contraseña@127.0.0.1:5432/calculaco?schema=public` (o el host que indique el proveedor). |
| `AUTH_SECRET` | 32+ caracteres aleatorios: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `APP_ENCRYPTION_KEY` | base64 de exactamente 32 bytes: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `NEXT_PUBLIC_SITE_URL` | `https://tudominio.com` (canonical, OG, sitemap). |
| `REVALIDATE_SECRET` | Secreto largo; habilita `POST /api/revalidate` y el script `pnpm revalidate`. |

Recomendadas:

| Variable | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `AUTH_URL` | `https://tudominio.com` |
| `AUTH_TRUST_HOST` | `true` |
| `TZ` | `America/Bogota` |
| `MEDIA_ROOT` | `/home/<usuario>/calculaco/storage/media` (ruta absoluta escribible) |
| `BACKUP_ROOT` | `/home/<usuario>/calculaco/storage/backups` |
| `TRM_MAX_AGE_HOURS` | `6` |
| `INDICATOR_REFRESH_SECRET` | Secreto para `/api/indicators/refresh` |

Opcionales: `SMTP_*`/`MAIL_*`, `GA4_MEASUREMENT_ID`, `ADSENSE_*`,
`DEEPSEEK_API_KEY` (o se configura desde `/admin/ia`).

> `NEXT_PUBLIC_SITE_URL` se incrusta en el HTML durante el build. Si el panel
> compila con las variables ya definidas, quedará correcta. Si compiló antes de
> definirlas, vuelve a desplegar (rebuild) para regenerar canonical/OG/sitemap.

## 3. Migraciones y arranque

En la terminal de cPanel (o **Terminal** del panel), dentro del proyecto:

```bash
pnpm install --frozen-lockfile
pnpm exec prisma migrate deploy   # aplica el esquema (idempotente)
pnpm start                        # next start (respeta PORT del panel)
```

Comandos disponibles:

| Comando | Uso |
|---|---|
| `pnpm start` | Arranque normal (`next start`, toma `PORT`). |
| `pnpm start:prod` | `prisma migrate deploy` + arranque (recomendado en el panel). |
| `pnpm start:dev` | Arranque local en 3200 (no usar en cPanel). |

En **Setup Node.js App**:

- Application root: carpeta del repositorio.
- Application startup file: `node_modules/next/dist/bin/next` **no** es válido en
  Passenger; usa el comando `pnpm start` si el panel lo permite, o crea un
  `server.js` de arranque (ver §7).
- Verifica que el `PORT` asignado por cPanel sea el que escucha Next (lo toma del
  entorno automáticamente).

## 4. Revalidar el contenido tras desplegar

El build puede completarse sin base de datos (páginas vacías). Después de
configurar las variables y arrancar la app:

```bash
SITE_URL=https://tudominio.com REVALIDATE_SECRET=... pnpm revalidate
```

El script llama a `POST /api/revalidate`, purga la caché y precalienta `/`,
`/calculadoras`, `/valores-legales`, `/blog` y `/sitemap.xml`.

Comprobación rápida:

```bash
curl -s https://tudominio.com/api/health
# {"status":"ok","service":"calculaco-web","database":"ok",...}
```

## 5. Primer superadministrador

```bash
pnpm admin:create --email tu@correo.com --password "<contraseña fuerte>"
```

Entra en `https://tudominio.com/admin`, enrola 2FA y revisa **Configuración
general** y **Parámetros legales**.

## 6. Worker y tareas programadas

cPanel no trae un worker persistente; dos opciones:

1. **Cron de cPanel** cada minuto:
   ```bash
   cd /home/<usuario>/calculaco && pnpm worker
   ```
   (mata procesos previos o usa un wrapper que evite duplicados; el worker
   procesa la cola de IA y publica latido en `/api/health`).
2. **Servicio systemd** si hay acceso root (ver `docs/DEPLOYMENT.md`).

Cron adicional (recomendado):

| Tarea | Comando | Frecuencia |
|---|---|---|
| Respaldo | `pnpm backup` | diaria |
| Indicadores IPC/UVT | `node scripts/update-indicators.mjs` | mensual |
| Revalidación | `pnpm revalidate` | tras cada despliegue |

El script de indicadores necesita Python con `openpyxl` (`PYTHON_BIN` si el
intérprete no lo tiene).

## 7. Arranque con Passenger (si el panel lo exige)

Si cPanel pide un archivo de arranque, crea `server.js` en la raíz:

```js
// Arranque para Passenger: usa el servidor standalone que genera Next.
process.env.NODE_ENV = "production";
process.chdir(__dirname);
require("./.next/standalone/server.js");
```

Y ejecuta `pnpm build` antes; el standalone ya incluye `server.js`, `public` y
`.next/static` sólo si se copian al directorio:
`cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/`.

Alternativa más simple: si el panel permite comandos, usa `pnpm start`.

## 8. Solución de problemas

| Síntoma | Causa / solución |
|---|---|
| `Failed to collect page data ... Variables de entorno inválidas` | Build antiguo. Actualiza al último commit: `lib/env.ts` ya tolera el build sin variables. |
| `@prisma/client did not initialize yet` | Falta `prisma generate`: asegúrate de que `pnpm install` ejecutó los scripts permitidos (están en `pnpm-workspace.yaml`) o ejecuta `pnpm exec prisma generate`. |
| Error 500 en todas las rutas | Faltan `DATABASE_URL`, `AUTH_SECRET` o `APP_ENCRYPTION_KEY` en el runtime. Revisa los logs de la app. |
| Páginas vacías tras el deploy | Falta la revalidación: `pnpm revalidate` (§4). |
| Canonical/OG con `localhost:3200` | Se compiló sin `NEXT_PUBLIC_SITE_URL`: define la variable y vuelve a desplegar. |
| `prisma migrate deploy` falla | `DATABASE_URL` incorrecta o PostgreSQL no accesible desde el hosting. |
| Subida de imágenes falla | `MEDIA_ROOT` debe ser una ruta absoluta escribible dentro de la cuenta. |
| Health en error | Revisa `/api/health` (`database`, `worker`) y los logs del proceso. |

## 9. Checklist

- [ ] Variables obligatorias definidas (incluida `REVALIDATE_SECRET`).
- [ ] `pnpm exec prisma migrate deploy` ejecutado.
- [ ] App arrancada y `/api/health` en 200 con `database: ok`.
- [ ] `pnpm revalidate` ejecutado (contenido real y sitemap actualizado).
- [ ] `pnpm admin:create`, 2FA enrolado y credenciales de prueba eliminadas.
- [ ] HTTPS activo y `AUTH_URL` igual al dominio.
- [ ] Cron de respaldo e indicadores configurado.
- [ ] `storage/` fuera del directorio público (permisos 750).
