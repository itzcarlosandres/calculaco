# Seguridad de CalculaCO

Documento de referencia de los controles implementados y de los riesgos
residuales. Se actualiza cuando cambia un control.

## 1. Activos a proteger

1. Cuentas y sesiones del personal administrativo.
2. Credenciales de terceros (API key de IA, SMTP, futuras de AdSense/GA4).
3. Contenido editorial en borrador y parámetros legales antes de publicarse.
4. Datos personales de contacto (formulario) y metadatos de navegación.
5. Integridad de los cálculos y de las fuentes normativas.
6. Respaldos de base de datos y biblioteca multimedia.

**No se almacenan** los valores que el usuario introduce en las calculadoras
(salario, deudas, ingresos). Ese es un requisito de diseño, no una promesa
retórica: el evento registrado solo contiene el slug de la calculadora y si el
resultado fue válido o bloqueado.

## 2. Autenticación

- Auth.js 5 (Credentials) con **estrategia JWT** y `maxAge` configurable
  (`AUTH_SESSION_MAX_AGE`, 8 h por defecto).
- Contraseñas con **bcrypt coste 12** (`lib/crypto.ts`). Política mínima: 12
  caracteres, distinta del correo, validada con Zod en servidor.
- Cada inicio de sesión crea una fila en `Session` (token aleatorio, expiración,
  hash de IP y user-agent). Los guards verifican que la sesión siga viva y no
  revocada, de modo que un JWT robado puede invalidarse desde el panel.
- Bloqueo tras 5 intentos fallidos durante 15 minutos; cada intento se registra
  en `LoginAttempt`.
- No existen credenciales por defecto. El primer superadministrador se crea con
  `pnpm admin:create` a partir de variables de entorno o argumentos; la
  contraseña nunca se imprime ni se versiona.

## 3. Segundo factor (2FA)

- TOTP **RFC 6238** implementado con `node:crypto` (HMAC-SHA1, 30 s, 6 dígitos,
  ventana ±1 paso). Verificado en pruebas con los vectores del RFC.
- Secreto cifrado con AES-256-GCM; códigos de recuperación almacenados como hash
  bcrypt y de un solo uso.
- Enrolamiento con QR (`otpauth://`) generado en el servidor.
- Obligatorio para SUPERADMIN/ADMIN por política operativa; el estado se expone
  en el panel y se audita cualquier cambio.

## 4. Gestión de sesiones y CSRF

- Cookies `HttpOnly`, `SameSite=Lax`, `Secure` en producción, `Path=/`.
- Auth.js firma y valida sus propias cookies (CSRF de inicio de sesión).
- Las Server Actions de Next verifican el origen de la petición (protección CSRF
  nativa). No se exponen endpoints de mutación por `GET`.
- Cierre de sesión individual y revocación masiva por usuario.
- Redirección posterior al login solo a rutas internas validadas (allowlist) para
  evitar *open redirect*.

## 5. Autorización (RBAC)

- 35 permisos agrupados (dashboard, calculadoras, contenido, IA, parámetros, SEO,
  publicidad, operación, usuarios, analíticas) y 5 roles de sistema.
- La verificación se hace **siempre en el servidor**: `proxy.ts` aporta una
  comprobación optimista de `/admin`, y cada página/Server Action comprueba el
  permiso real. Nunca se confía en ocultar un botón.
- **Incidencia corregida (2026-12-04):** el guard del panel invocaba la función
  asíncrona `forbidden()` sin `await`, por lo que el redirect no se ejecutaba y la
  página se renderizaba igualmente para un rol sin permiso. Ahora se hace
  `await forbidden(permission)`; verificado en e2e con el rol EDITOR sobre
  `/admin/usuarios` (acaba en `/admin/sin-permiso?permiso=user.view`). Los 15
  puntos de uso de `forbidden()`/`unauthorized()` se auditaron; solo ese carecía
  del `await`.
- Nota de comportamiento: cuando el layout del panel ya transmitió el shell, el
  `redirect()` de Next se resuelve en el cliente (HTTP 200 con la redirección
  incrustada). No se filtran datos: la consulta ocurre después del guard. El
  acceso sin sesión sí devuelve un 307 real desde `proxy.ts`.
- Cada mutación escribe `AuditLog` (actor, acción, recurso, antes/después, IP
  hasheada, user-agent) en la misma transacción que el cambio.

## 6. Validación de entrada

- Zod en servidor para todo formulario y Server Action; el cliente valida por
  experiencia de usuario, no por seguridad.
- Normalización de importes (`parseMoneyInput`) antes de validar.
- Límites de longitud y rango en campos de texto y números.
- Ninguna consulta SQL construida por concatenación: Prisma parametriza; el SQL
  crudo (claim de la cola IA) usa `$queryRaw` con template etiquetado.

## 7. XSS y sanitización

- React escapa por defecto. `dangerouslySetInnerHTML` solo se usa con HTML
  producido por el servidor y previamente saneado con `lib/sanitize.ts`
  (allowlist de etiquetas/atributos, sin `script`, `iframe`, `style`, ni eventos
  `on*`; enlaces externos con `rel="noopener noreferrer nofollow"`).
- Todo texto generado por IA se considera no confiable y se sanitiza antes de
  guardarse.
- Los JSON-LD se generan a partir de datos controlados del sitio (nunca de
  contenido de usuario sin sanear).

## 8. SSRF y llamadas externas

- El endpoint del proveedor de IA se configura **solo desde el servidor** y se
  valida contra una allowlist de hosts (`api.deepseek.com` y, si se habilita,
  el host explícito configurado). No se acepta una URL arbitraria desde el
  navegador.
- No existen endpoints que descarguen URLs proporcionadas por usuarios.
- Las llamadas salientes tienen timeout y número máximo de reintentos.

## 9. Archivos y medios

- Biblioteca multimedia: allowlist de MIME (imágenes y PDF/documentos
  permitidos), verificación de tamaño, nombre de archivo generado por el
  servidor (no se conserva el nombre original en disco), checksum SHA-256.
- Se almacenan fuera de `public/` y se sirven por Route Handler con validación de
  ruta (sin traversal), `Content-Type` controlado y caché inmutable.
- Los respaldos viven en `storage/backups`, nunca en una URL pública.

## 10. Cabeceras y CSP

Cabeceras aplicadas globalmente: `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`,
`Permissions-Policy` restrictiva, `Strict-Transport-Security` en producción.

**CSP (decisión ADR):**

- `/admin/*` (dinámico): CSP estricta con **nonce** por petición, `default-src
  'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`.
- Sitio público (ISR/estático): política restrictiva sin nonce, para no forzar
  renderizado dinámico ni romper la hidratación de páginas prerenderizadas.
  Se restringe `object-src`, `base-uri`, `frame-ancestors` y se permite el script
  propio necesario para la hidratación y los JSON-LD.
- Cuando se active AdSense/GA4 se añadirán **solo** los dominios oficiales
  necesarios, condicionados a consentimiento. El punto de extensión está
  documentado en `proxy.ts`.

## 11. Límite de peticiones (rate limiting)

Presets en `lib/rate-limit.ts`: login (8/15 min), 2FA (6/10 min), recuperación
(5/h), contacto (5/h), búsqueda (60/min), analítica (120/min), encolado de IA
(10/h).

**Limitación declarada:** el almacén es en memoria del proceso. Con una sola
instancia (Docker Compose / VPS) es suficiente; si se escala horizontalmente hay
que sustituirlo por un almacén compartido manteniendo la interfaz.

## 12. Secretos

- `AUTH_SECRET` y `APP_ENCRYPTION_KEY` son obligatorios y se validan al arrancar.
- API keys y secretos TOTP se cifran en reposo con AES-256-GCM; la rotación usa
  `APP_ENCRYPTION_KEY_PREVIOUS`.
- Los logs pasan por `lib/logger.ts`, que redacta claves sensibles y trunca
  valores largos. Nunca se registran contraseñas, tokens ni la API key.
- `.env` está ignorado por git; solo se versiona `.env.example` sin secretos.

## 13. Auditoría y monitoreo

- `AuditLog` para mutaciones administrativas y eventos de autenticación.
- `/api/health` verifica base de datos y latido del worker de IA.
- Los errores de cálculo se registran sin datos del usuario.

## 14. Riesgos residuales y pendientes

| Riesgo | Estado |
|---|---|
| Rate limit por instancia | Aceptado para una instancia; documentado |
| Sin WAF/IPS perimetral | Recomendado en el proxy del VPS |
| CMP certificada por Google | Pendiente: la publicidad está desactivada |
| Verificación de correo en cuentas nuevas | El alta de usuarios la hace un administrador |
| Integración Search Console (OAuth) | Pendiente de credenciales |
| Auditoría de dependencias automatizada | Ejecutar `pnpm audit` en CI |
| 2FA obligatorio a nivel de aplicación | Aplicado por política de rol; se recomienda forzar en el primer inicio de sesión |

## 15. Checklist antes de publicar

1. `AUTH_SECRET`, `APP_ENCRYPTION_KEY` nuevas y de 32 bytes; `AUTH_URL` con el
   dominio HTTPS real.
2. Superadministrador creado y 2FA enrolado; usuario de pruebas eliminado.
3. `NODE_ENV=production`, cookies `Secure`, HSTS activo.
4. Migraciones aplicadas con `prisma migrate deploy`; respaldo verificado.
5. AdSense/GA4 desactivados hasta contar con consentimiento y CMP.
6. Revisar `docs/STATUS.md`: pendientes legales y editoriales.
