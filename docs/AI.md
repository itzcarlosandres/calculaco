# Integración de inteligencia artificial

CalculaCO usa IA **solo para contenido editorial**. Los cálculos son siempre
deterministas y verificables; la IA nunca produce cifras de una calculadora.

## 1. Principios

1. La IA redacta **borradores**; una persona los revisa y aprueba.
2. Ningún contenido laboral, tributario o legal se publica automáticamente.
3. No se inventan leyes, decretos, estadísticas, citas ni URLs. Si falta un dato,
   se marca como pendiente de verificación.
4. La IA no afirma haber consultado Internet: solo usa el contexto que el editor
   adjunta (fuentes oficiales) o el contenido que ya existe en el sitio.
5. Toda respuesta se trata como **no confiable** y se sanitiza antes de guardarse.

## 2. Arquitectura

```
Panel → Server Action (permiso ai.generate)
         └─ enqueueJob() → tabla AIJob (PostgreSQL, estado QUEUED)
worker/index.ts (proceso separado)
   ├─ claimNextJob() con FOR UPDATE SKIP LOCKED (claim atómico)
   ├─ presupuesto (AIUsage del día/mes vs AIProvider.dailyBudgetUsd/monthlyBudgetUsd)
   ├─ provider.chat() → DeepSeek (fetch server-only, timeout y reintentos)
   ├─ sanitizeContentHtml() de la respuesta
   └─ Article (PENDING_REVIEW) + ArticleRevision + AIUsage + AuditLog
```

- **Cola en PostgreSQL**: no hay Redis. El claim atómico evita que dos workers
  tomen el mismo trabajo.
- **Concurrencia limitada** por `AI_WORKER_CONCURRENCY` (default 1).
- **Latido** en `SiteSetting` (`worker.lastHeartbeatAt`), expuesto en `/api/health`.
- **Deduplicación** por `AIJob.dedupeKey` para no encolar el mismo tema dos veces.
- **Cancelación** y **reintentos** con backoff; el error queda registrado.

## 3. Proveedor

- Interfaz única `AIProvider` (`lib/ai/provider.ts`) e implementación DeepSeek
  (`lib/ai/deepseek.ts`). Cambiar de proveedor implica implementar la interfaz,
  no tocar el worker.
- Configuración administrable: `baseUrl`, `model`, `temperature`, `maxTokens`,
  `timeoutMs`, `maxRetries`, `isEnabled`, presupuestos y `apiKeyEncrypted`.
- La **API key** se cifra con AES-256-GCM (`APP_ENCRYPTION_KEY`) y solo se
  descifra en el servidor; la UI muestra únicamente los últimos 4 caracteres.
- Botón «Probar conexión»: hace una llamada real y registra
  `lastCheckAt/lastCheckOk/lastCheckMessage`. **No** se simula el resultado.

## 4. Estado en este entorno

| Elemento | Estado |
|---|---|
| Adaptador, cola, worker, plantillas, presupuestos | Implementados y probados con un **servidor HTTP de prueba** que simula DeepSeek |
| Cuenta de DeepSeek con saldo | **No disponible** (la API responde 401/402) |
| Generación real de artículos | **Bloqueada por credenciales**: el panel muestra «IA no configurada» y el worker no realiza llamadas |

Mientras no exista una API key válida, el sistema no llama a la red: es un
bloqueo explícito, no un fallo silencioso ni una simulación.

## 5. Presupuesto y costos

- `AIUsage` registra tokens de entrada/salida, costo estimado y latencia por
  llamada.
- Antes de procesar un trabajo se compara el gasto acumulado del día y del mes con
  los presupuestos configurados. Si se excede, el trabajo no se ejecuta y se
  registra el motivo.
- El panel de IA muestra consumo de tokens y costo estimado reales (no cifras
  inventadas). Sin llamadas, los valores son cero.

## 6. Flujo editorial

```
Idea → investigación documental → generación → validación → revisión humana
     → aprobación → publicación programada
```

- Estados del artículo: `DRAFT`, `GENERATING`, `PENDING_REVIEW`, `APPROVED`,
  `SCHEDULED`, `PUBLISHED`, `ARCHIVED`.
- Cada cambio relevante crea una `ArticleRevision` con autor y nota.
- El editor puede adjuntar fuentes oficiales como contexto del prompt; el prompt
  de sistema prohíbe inventar el resto.

## 7. AI Studio

Genera ideas, títulos SEO, esquemas, artículos, metadescripciones, extractos,
preguntas frecuentes, enlaces internos, reescrituras y correcciones, además de
documentación editorial para calculadoras y descripciones de categorías.

Formulario de generación: tema, palabra clave principal y secundarias, categoría,
intención de búsqueda, extensión, tono, público objetivo, fuentes, calculadoras
relacionadas e instrucciones adicionales.

Generación masiva: pegar temas (uno por línea) o CSV → un trabajo independiente
por tema, con progreso, cancelación, reintentos, errores, consumo y prevención de
duplicados.

## 8. Seguridad

- La API key nunca llega al navegador ni aparece en logs o respuestas.
- El endpoint del proveedor se configura solo en el servidor (protección SSRF).
- Las respuestas se sanitizan con `lib/sanitize.ts` (sin scripts, iframes ni
  atributos de evento).
- El encolado exige permiso `ai.generate` y tiene rate limit.
- Los prompts no se registran completos si contienen datos sensibles.
