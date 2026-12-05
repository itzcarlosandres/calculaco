# Base de datos de CalculaCO

PostgreSQL 16 + Prisma ORM 6.19. Esquema: `prisma/schema.prisma`.
Migraciones: `prisma/migrations/` (aplicar con `pnpm db:deploy` en producción).
Seed idempotente: `prisma/seed.ts` (`pnpm db:seed`).

## 1. Convenciones

- **Identificadores**: `cuid()` en todas las tablas.
- **Auditoría temporal**: `createdAt`/`updatedAt` en todas las entidades de
  contenido; `updatedAt` con `@updatedAt`.
- **Borrado lógico** (`deletedAt`) para contenido editorial (Calculator, Article,
  Page) con el fin de conservar historial y enlaces. Los borrados físicos quedan
  para registros de sistema y dependen de `onDelete` explícito.
- **Dinero**: `Decimal(18,2)`; los parámetros admiten `Decimal(18,4)` para UVT y
  porcentajes con decimales.
- **Fechas de vigencia**: `validFrom`/`validTo` como instantes normalizados a
  medianoche UTC (comparación de fechas civiles). Colombia no tiene DST.
- **JSON**: se usa para payloads versionados (snapshots, TOC, FAQ, referencias).
- **Índices**: los declarados por consulta real (slug único, `status+publishedAt`,
  `validFrom/validTo`, `status+priority+createdAt` de la cola IA, etc.).

## 2. Grupos de entidades

### Identidad y acceso
| Tabla | Propósito | Notas |
|---|---|---|
| `User` | Personal administrativo | `passwordHash` bcrypt, 2FA (`twoFactorSecret` cifrado, `recoveryCodes` hasheados), bloqueo por intentos |
| `Role`, `Permission`, `UserRole`, `RolePermission` | RBAC granular | 35 permisos en 10 grupos, 5 roles de sistema |
| `Session` | Registro de sesiones activas | Permite revocar sesiones JWT y auditar accesos |
| `Account`, `VerificationToken` | Compatibilidad con Auth.js | Estrategia JWT; no se usan hoy |
| `PasswordResetToken` | Recuperación de contraseña | Token hasheado, caducidad, un solo uso |
| `LoginAttempt` | Fuerza bruta / forense | Email + hash de IP, sin datos completos |

### Catálogo
| Tabla | Propósito |
|---|---|
| `Category` | Categorías de calculadoras y de blog (`kind`) |
| `Calculator` | Ficha editorial; `engineKey` apunta a un motor registrado en código |
| `CalculatorVersion` | Snapshot JSON por cambio |
| `CalculatorRelated` | Relacionadas ordenadas (M2M) |

### Parámetros legales
| Tabla | Propósito |
|---|---|
| `LegalParameter` | Identidad (clave, etiqueta, unidad, categoría) |
| `LegalParameterVersion` | Valor + vigencia + fuente + referencia + verificación + estado |
| `EconomicIndicator`, `EconomicIndicatorValue` | Indicadores con fuente (sin valores inventados) |

### CMS
`Article`, `ArticleRevision`, `Tag`, `ArticleTag`, `ArticleCalculator`, `Media`,
`Page`, `Menu`, `MenuItem`. Estados de artículo: `DRAFT`, `GENERATING`,
`PENDING_REVIEW`, `APPROVED`, `SCHEDULED`, `PUBLISHED`, `ARCHIVED`.

### IA
`AIProvider` (un registro por proveedor; API key cifrada), `AIPrompt` (plantillas),
`AIJob` (cola persistente), `AIUsage` (tokens y costo por llamada).

### Operación
`AdPlacement`, `SiteSetting`, `SEOSetting`, `Redirect`, `AnalyticsEvent`,
`SearchLog`, `ContactMessage`, `AuditLog`, `BackupRecord`.

## 3. Relaciones y política de eliminación

| Relación | `onDelete` | Motivo |
|---|---|---|
| `Calculator.category` | `Restrict` | No borrar una categoría con calculadoras |
| `CalculatorVersion.calculator` | `Cascade` | El historial no sobrevive al registro |
| `CalculatorRelated.*` | `Cascade` | Vínculos sin sentido si falta un extremo |
| `LegalParameterVersion.parameter` | `Cascade` | Versiones dependen del parámetro |
| `Article.author` | `Restrict` | No borrar usuarios con autoría |
| `ArticleRevision.article` | `Cascade` | Historial del artículo |
| `Media.uploadedBy` | `SetNull` | Conservar el archivo si sale el usuario |
| `AIJob.prompt` | `SetNull` | Los jobs no dependen de plantillas activas |
| `AIUsage.job` | `SetNull` | Conservar el consumo aunque se limpie la cola |
| `AuditLog.actor` | `SetNull` | La auditoría debe sobrevivir al usuario |

## 4. Reglas de integridad de negocio

1. Un `Calculator.engineKey` debe existir en `calculators/registry.ts`. El panel
   solo ofrece motores registrados (nunca código arbitrario).
2. Una versión de parámetro se considera vigente si
   `validFrom <= fecha < validTo` (`validTo` nulo = sin fin). El servicio detecta
   solapamientos al crear versiones nuevas.
3. Un parámetro `PENDING_REVIEW` tiene `value = NULL`; las calculadoras que lo
   requieren se bloquean.
4. Los artículos generados por IA nacen en `PENDING_REVIEW`; publicar exige
   permiso `article.publish` y registro de aprobación.
5. Toda mutación administrativa escribe `AuditLog` en la misma transacción.

## 5. Migraciones

```bash
pnpm db:migrate        # desarrollo: crea y aplica migración
pnpm db:deploy         # producción: aplica migraciones pendientes
pnpm db:reset          # ⚠️ borra y recrea la base de desarrollo (con seed)
pnpm db:seed           # seed idempotente
```

- En producción el contenedor ejecuta `prisma migrate deploy` al arrancar.
- Las migraciones se versionan; nunca se edita una migración ya aplicada.
- Antes de una migración destructiva: respaldo verificado (`pnpm backup`).

## 6. Seed

El seed crea roles y permisos, categorías, **todo el catálogo de calculadoras
registradas**, parámetros legales verificados (o ninguno si la investigación no
ha entregado datos), páginas institucionales, menús, configuración, ubicaciones
publicitarias (desactivadas), plantillas de IA, indicadores (sin valores), el
superadministrador de `.env` y, solo en desarrollo, usuarios de prueba.

Es idempotente: se puede ejecutar varias veces. No sobrescribe contraseñas ya
establecidas ni crea métricas ficticias.

## 7. Respaldos

Ver `docs/BACKUPS.md`. Resumen: `pg_dump` en formato custom comprimido, checksum
SHA-256, registro en `BackupRecord`, retención configurable y almacenamiento
fuera de `public/`.

## 8. Indicadores económicos

`pnpm indicators:update` actualiza TRM (dataset de la Superintendencia Financiera en
`datos.gov.co`), IPC mensual y anual (anexos XLSX del DANE) y UVT (desde el
parámetro legal verificado). Cada valor queda en `EconomicIndicatorValue` con
periodo, fuente y fecha de verificación, y la ejecución se registra en
`AuditLog`. Requiere `openpyxl` en el intérprete de Python (`PYTHON_BIN` para
apuntar a uno que lo tenga).

**TRM automática (sin cron obligatorio):** al cargar la home, `listPublicIndicators()`
llama a `refreshTrmIfStale()`. Si el valor verificado tiene más de
`TRM_MAX_AGE_HOURS` horas (6 por defecto), se consulta la Superfinanciera con un
timeout de 5 s y se actualiza el indicador (con auditoría). Como la home es ISR
cada hora, el refresco ocurre solo, como máximo una vez por revalidación; si la
fuente falla, se conserva el último valor bueno. Un candado en memoria evita
consultas simultáneas. Para forzarlo desde fuera existe
`/api/indicators/refresh` (protegido con `INDICATOR_REFRESH_SECRET`).

## 9. Estado actual

- Base de desarrollo `calculaco_dev` migrada y sembrada.
- Base de pruebas `calculaco_test` para Playwright (se recrea desde el seed).
- Servidor PostgreSQL 16 local del entorno de desarrollo; en producción se usa el
  servicio `db` de Docker Compose o un PostgreSQL gestionado.
