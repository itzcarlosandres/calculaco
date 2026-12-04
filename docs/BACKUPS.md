# Respaldos y restauración de CalculaCO

Procedimiento real, evidencia de ejecución y limitaciones conocidas. El respaldo
está implementado en `scripts/backup.ts` (con utilidades puras en
`scripts/backup-core.ts` y `scripts/backup-io.ts`) y la restauración en
`scripts/restore.ts`.

> Resumen: **respaldo y restauración se ejecutaron de verdad** contra PostgreSQL
> 16 local. Los datos concretos (tamaño, checksum, entradas de `pg_restore`,
> resultados) están en las secciones de evidencia. Docker no está instalado en la
> máquina de desarrollo: el respaldo dentro de contenedores no se probó.

## Qué se respalda

| Tipo (`BackupKind`) | Estado | Contenido |
| --- | --- | --- |
| `DATABASE` | **Implementado y probado** | Volcado completo de PostgreSQL 16 en formato custom de `pg_dump`, comprimido con gzip. |
| `MEDIA` | Pendiente | `storage/media` (biblioteca multimedia). El script lo rechaza con un mensaje claro: no se debe fingir un respaldo que no existe. |
| `FULL` | Pendiente | Base de datos + media en un solo artefacto. |

El respaldo de base de datos **no** incluye la biblioteca multimedia ni archivos
subidos. Mientras `MEDIA` no esté implementado, los archivos de `MEDIA_ROOT`
deben respaldarse por separado (por ejemplo, `rsync`/snapshots del volumen) y esa
copia no queda registrada en `BackupRecord`.

## Flujo del respaldo

`pnpm backup` (o `docker compose exec worker pnpm backup`) hace:

1. Lee `DATABASE_URL`, `BACKUP_ROOT`, `PG_DUMP_BIN` y la retención.
2. Valida que `BACKUP_ROOT` **no esté dentro de `public/`** (todo lo que está en
   `public/` se sirve por HTTP).
3. Crea el registro `BackupRecord` en estado `RUNNING` (antes del volcado).
4. Ejecuta `pg_dump --format=custom --compress=0 --no-owner --no-privileges`
   enviando la salida a stdout. La contraseña viaja por `PGPASSWORD`, nunca como
   argumento visible en la lista de procesos.
5. Comprime la salida con gzip en streaming hacia
   `BACKUP_ROOT/<base>-<UTC>-<nonce>.dump.gz` (archivo `.partial` y renombrado
   final).
6. Calcula el tamaño real y el checksum SHA-256 del archivo comprimido.
7. Actualiza el registro a `COMPLETED` con `sizeBytes` (BigInt) y `checksum`.
8. Aplica la retención sobre respaldos `COMPLETED` antiguos.

En caso de error:

- Se borra el archivo parcial y el archivo final incompleto.
- El registro pasa a `FAILED` con la causa en `notes` (hasta 500 caracteres,
  redactando contraseña y cadena de conexión).
- El proceso termina con código 1.

### Uso

```bash
# Respaldo con la retención del entorno (BACKUP_RETENTION_DAYS) o 14 días
pnpm backup

# Retención para esta ejecución
pnpm backup --retention 7

# Solo se implementa DATABASE; MEDIA/FULL fallan con aviso explícito
pnpm backup --kind DATABASE

# Ayuda
pnpm backup --help
```

Variables:

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `DATABASE_URL` | — (obligatoria) | Base de datos a respaldar. |
| `BACKUP_ROOT` | `./storage/backups` | Directorio destino, fuera de `public/`. |
| `BACKUP_RETENTION_DAYS` | `14` | Días de retención (entero 1–3650). |
| `PG_DUMP_BIN` | `pg_dump` | Ruta o nombre del binario. En Windows conviene la ruta absoluta a `pg_dump.exe`. |
| `PG_RESTORE_BIN` | `pg_restore` | Solo restauración. |

## Ubicación y nombres

- `BACKUP_ROOT` en desarrollo: `./storage/backups` (ignorado por git).
- En Docker: volumen nombrado `calculaco-storage-backups` montado en
  `/app/storage/backups`.
- Nombre: `<base_normalizada>-<AAAAMMDD>-<HHMMSS>-<nonce>.dump.gz`, todo en UTC.
  Ejemplo: `calculaco_dev-20261204-042839-73a1aa.dump.gz`.
- El nombre es `@unique` en `BackupRecord`; el `nonce` evita colisiones dentro del
  mismo segundo.
- El archivo es un **volcado custom de PostgreSQL comprimido con gzip**, no SQL
  plano. Para inspeccionarlo hay que descomprimirlo.

## Registro en `BackupRecord`

| Campo | Uso |
| --- | --- |
| `filename` | Nombre único del archivo (clave para restaurar sin pasar checksum). |
| `kind` | `DATABASE` (implementado). |
| `status` | `RUNNING` mientras se ejecuta; `COMPLETED` si termina bien; `FAILED` si falla. |
| `sizeBytes` | Tamaño del `.dump.gz` en bytes (`BigInt`). |
| `checksum` | SHA-256 hexadecimal del `.dump.gz`. |
| `storagePath` | Ruta absoluta del archivo. |
| `notes` | Contexto del respaldo o causa del fallo (redactada). |
| `startedAt` / `finishedAt` | Marcas de tiempo del registro. |

Estados esperados:

- `RUNNING`: proceso en curso. Un `RUNNING` antiguo indica una ejecución
  interrumpida (caída del proceso/máquina); no se considera un respaldo válido y
  debe revisarse/limpiarse manualmente.
- `COMPLETED`: archivo verificado con checksum y tamaño.
- `FAILED`: no hay archivo utilizable; la causa está en `notes`.

## Retención

La retención se mide en días y se configura con `BACKUP_RETENTION_DAYS` o
`--retention <días>`:

- Se consideran solo registros `DATABASE` + `COMPLETED` con
  `createdAt < ahora − N días`.
- Para cada uno se borra el archivo (solo si está dentro de `BACKUP_ROOT`) y luego
  el registro.
- Los `FAILED` **no** se eliminan automáticamente: sirven de diagnóstico.
- La política se aplica **después** de completar el respaldo actual; el respaldo
  recién creado nunca se elimina.
- `--retention 0`, negativos, decimales o texto se rechazan con un error claro.

Recomendación operativa:

- Local (mismo servidor/volumen): 7–14 días con respaldo diario.
- Copia externa (otro servidor, almacenamiento de objetos, cinta): semanal y
  mensual, con retención mayor. **La retención de este script no gestiona copias
  externas**; esas se administran aparte.
- Sin copia externa, un respaldo en el mismo host no protege contra pérdida del
  servidor o del volumen.

## Verificación

### Checksum

```bash
# Linux
sha256sum storage/backups/calculaco_dev-20261204-042839-73a1aa.dump.gz

# Windows PowerShell
Get-FileHash storage\backups\calculaco_dev-20261204-042839-73a1aa.dump.gz -Algorithm SHA256
```

El valor debe coincidir con `BackupRecord.checksum`. `pnpm restore` lo verifica
automáticamente y aborta si no coincide.

### Estructura del archivo

```bash
# Linux/macOS: pg_restore lee el archivo desde stdin
gzip -dc storage/backups/calculaco_dev-20261204-042839-73a1aa.dump.gz | pg_restore --list

# Windows (PowerShell): descomprimir a un temporal y listar
node -e "const fs=require('fs'),z=require('zlib');fs.writeFileSync('temporal.dump', z.gunzipSync(fs.readFileSync(process.argv[1])))" storage\backups\calculaco_dev-20261204-042839-73a1aa.dump.gz
& "C:\Program Files\PostgreSQL\16\bin\pg_restore.exe" --list temporal.dump
Remove-Item temporal.dump
```

Un volcado válido muestra la cabecera `; Archive created at ...`, `Format: CUSTOM`
y una lista de entradas de TOC (tipos, tablas, secuencias, datos). Si no lista
entradas, el archivo está incompleto o corrupto.

### Prueba de restauración (recomendada tras cada cambio importante)

Restaurar siempre primero en una base desechable:

```bash
pnpm restore --file <archivo> --yes \
  --database-url "postgresql://usuario:clave@127.0.0.1:5432/calculaco_restore_test?schema=public"
```

## Restauración

`pnpm restore` (o `docker compose exec worker pnpm restore ...`) aplica estas
salvaguardas, en este orden:

1. Exige `--file` y `--yes`. Sin `--yes` no toca la base (código 2).
2. El archivo debe existir y estar **dentro de `BACKUP_ROOT`** (rechaza
   `../`, rutas absolutas externas y archivos inexistentes).
3. Verifica el checksum: usa `--checksum` o, por defecto, el guardado en
   `BackupRecord` con el mismo nombre de archivo. Si no hay checksum, aborta.
4. Descomprime a un temporal y ejecuta `pg_restore --list`; si no hay entradas,
   aborta.
5. Ejecuta `pg_restore --clean --if-exists --exit-on-error --no-owner
   --no-privileges` contra la base destino, con la contraseña por `PGPASSWORD`.
6. Registra el evento en `AuditLog` (`backup.restore`) y borra el temporal.

**La restauración es destructiva**: `--clean --if-exists` elimina los objetos de
la base destino antes de recrearlos. El script lo advierte en pantalla y por eso
exige `--yes`.

### Procedimiento recomendado en producción

1. Detener el worker (evita escrituras de IA durante la ventana):
   `docker compose stop worker`.
2. Elegir el respaldo y verificar checksum y `pg_restore --list`.
3. Ensayar la restauración en `calculaco_restore_test` y comprobar datos.
4. Tomar un respaldo de seguridad de la base actual antes de sobrescribirla.
5. Ejecutar la restauración sobre la base real (ventana de mantenimiento).
6. Revisar `prisma migrate status` y aplicar migraciones pendientes si el
   respaldo es de una versión anterior.
7. Arrancar `app` y `worker`; comprobar `/api/health`, login y conteos básicos.
8. Confirmar que el worker vuelve a latir y que la cola de IA está sana.

### Uso

```bash
# Restauración normal (checksum tomado de BackupRecord)
pnpm restore --file calculaco_dev-20261204-042839-73a1aa.dump.gz --yes

# Ensayo en otra base, con checksum explícito
pnpm restore --file calculaco_dev-20261204-042839-73a1aa.dump.gz --yes \
  --checksum aebe4e0054e09e145965ef66c2b549434796d3a222f268ad4abb999a7478f78f \
  --database-url "postgresql://postgres:postgres@127.0.0.1:5432/calculaco_restore_test?schema=public"

# Ayuda
pnpm restore --help
```

## Evidencia de las ejecuciones reales

Fecha de las pruebas: **2026-12-04 (UTC)** en la máquina de desarrollo Windows,
PostgreSQL 16.14 local (`127.0.0.1:5432`), base `calculaco_dev`.

### Respaldo real

Comando: `pnpm backup`

```
[backup] base de datos: postgres@127.0.0.1:5432/calculaco_dev
[backup] destino: C:\MAMP\htdocs\calculaco\storage\backups
[backup] archivo: calculaco_dev-20261204-042839-73a1aa.dump.gz
[backup] registro BackupRecord: cmx8hhcz10000uvagsy9dvx9q (RUNNING)
[backup] estado: COMPLETED
[backup] tamaño: 56.9 KB (58295 bytes)
[backup] checksum SHA-256: aebe4e0054e09e145965ef66c2b549434796d3a222f268ad4abb999a7478f78f
[backup] ruta final: C:\MAMP\htdocs\calculaco\storage\backups\calculaco_dev-20261204-042839-73a1aa.dump.gz
[backup] retención: 14 días
[backup] retención aplicada: 0 registro(s) y 0 archivo(s) eliminados
[backup] respaldo completado en 0.56 s
```

Verificación independiente:

| Dato | Valor |
| --- | --- |
| Archivo | `storage/backups/calculaco_dev-20261204-042839-73a1aa.dump.gz` |
| Tamaño comprimido | **58.295 bytes** (56,9 KiB) |
| Tamaño descomprimido | **302.618 bytes** |
| SHA-256 (`Get-FileHash`) | `aebe4e0054e09e145965ef66c2b549434796d3a222f268ad4abb999a7478f78f` |
| `BackupRecord` | `status=COMPLETED`, `kind=DATABASE`, `sizeBytes=58295`, `checksum` = el anterior |
| `pg_restore --list` | `TOC Entries: 249`, `Format: CUSTOM`, `Compression: none` (el gzip es externo), `Dumped from database version: 16.14`, `Dumped by pg_dump version: 16.14` |
| Entradas de archivo (líneas sin comentarios) | **245** |

### Restauración real (base desechable)

Se creó `calculaco_restore_test`, se restauró el respaldo y se verificó el
contenido; después se eliminó la base de ensayo.

```
[restore] archivo: C:\MAMP\htdocs\calculaco\storage\backups\calculaco_dev-20261204-042839-73a1aa.dump.gz
[restore] checksum SHA-256 verificado: aebe4e0054e09e145965ef66c2b549434796d3a222f268ad4abb999a7478f78f
[restore] base destino: postgres@127.0.0.1:5432/calculaco_restore_test
[restore] ADVERTENCIA: pg_restore --clean --if-exists elimina y recrea los objetos de la base destino.
[restore] archivo válido: 245 entrada(s) listadas por pg_restore --list
[restore] restauración completada: 245 entrada(s)
[restore] tiempo: 1.04 s
```

Conteos en la base restaurada:

| Tabla | Filas |
| --- | --- |
| `User` | 2 |
| `Calculator` | 20 |
| `Article` | 2 |
| `_prisma_migrations` | 1 |

### Salvaguardas probadas

| Caso | Resultado real |
| --- | --- |
| Restaurar sin `--yes` | Bloqueado, código de salida 2. |
| Checksum incorrecto (`000…000`) | Abortado, código 1: "El checksum no coincide…". |
| Archivo inexistente | Abortado, código 1. |
| `--file ../.env` (fuera de `BACKUP_ROOT`) | Abortado, código 1: "debe estar dentro de BACKUP_ROOT". |
| `pg_dump` que falla (binario de prueba) | `BackupRecord` en `FAILED` con la nota del error; archivo parcial eliminado. El registro de prueba se eliminó después con Prisma. |
| Creación de superadministrador (`pnpm admin:create`) | Usuario `smoke.test@calculaco.local` con rol SUPERADMIN, hash bcrypt `$2b$12$`; eliminado después con Prisma. |

## Programar respaldos

No hay planificador integrado ni cron dentro del contenedor. Opciones:

```bash
# Cron del host con Docker (usar -T para no asignar TTY)
0 3 * * * cd /opt/calculaco && docker compose exec -T worker pnpm backup >> /var/log/calculaco-backup.log 2>&1

# Si el worker está detenido, usar un contenedor efímero con los mismos volúmenes
0 3 * * * cd /opt/calculaco && docker compose run --rm -T worker pnpm backup >> /var/log/calculaco-backup.log 2>&1
```

```ini
# systemd timer (host con Docker), ejemplo no probado en esta máquina
# /etc/systemd/system/calculaco-backup.service
[Unit]
Description=Respaldo de CalculaCO
[Service]
Type=oneshot
WorkingDirectory=/opt/calculaco
ExecStart=/usr/bin/docker compose exec -T worker pnpm backup
```

```ini
# /etc/systemd/system/calculaco-backup.timer
[Unit]
Description=Respaldo diario de CalculaCO
[Timer]
OnCalendar=*-*-* 03:00:00
Persistent=true
[Install]
WantedBy=timers.target
```

Después de programarlo: verificar al día siguiente que existe un nuevo
`BackupRecord` `COMPLETED`, que el archivo se copió fuera del servidor y que la
retención no está borrando copias que aún se necesitan.

## Pendientes y limitaciones conocidas

- **MEDIA/FULL no implementados**: solo `DATABASE`. La biblioteca multimedia debe
  respaldarse por separado hasta que se implemente.
- **Sin cifrado del archivo**: gzip no cifra. El respaldo contiene datos
  personales; proteger el volumen/ruta con permisos estrictos y cifrar la copia
  externa (por ejemplo, con `gpg`/`age`) es responsabilidad de la operación. No
  implementado en el script.
- **Sin verificación automática posterior**: el script calcula checksum, pero la
  comprobación con `pg_restore --list` y la prueba de restauración son manuales
  (este documento deja el procedimiento y la evidencia).
- **Sin copia externa automática**: la retención solo gestiona archivos locales.
- **Sin planificador incluido**: usar cron/systemd timer.
- **Compatibilidad de versiones**: el respaldo se hizo con `pg_dump` 16.14. Un
  `pg_dump` más nuevo puede leer servidores más antiguos; un `pg_dump` más
  antiguo que el servidor no es compatible. Mantener el cliente de PostgreSQL 16
  alineado con el servidor.
- **`RUNNING` huérfanos**: si el proceso muere, el registro queda en `RUNNING`.
  Revisar y marcar/eliminar manualmente; no se consideran respaldos válidos.
- **Docker no verificado en esta máquina**: `docker compose exec worker pnpm backup`
  y los volúmenes no se ejecutaron aquí (Docker no está instalado). El script y el
  `pg_dump`/`pg_restore` sí se probaron de forma nativa.
