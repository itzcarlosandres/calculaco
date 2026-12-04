import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { serverEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import {
  countMediaReferences,
  createMediaRow,
  deleteMediaRow,
  findMediaByFilename,
  findMediaById,
  findMediaForAdmin,
  findMediaOptions,
  runInTransaction,
  updateMediaRow,
  writeAuditLog,
  type AdminMediaRow,
  type ContentActor,
} from "@/repositories/content-admin.repository";
import {
  buildStoredFilename,
  extensionForMime,
  isAllowedUploadMime,
  isImageMime,
  isWithinSizeLimit,
  MAX_UPLOAD_BYTES,
  sanitizeOriginalName,
  UPLOAD_MIME_LABEL,
} from "@/features/admin/media/lib/mime";
import {
  mediaRelativePath,
  mediaUrlFor,
  relativeFromSegments,
  resolveInsideRoot,
} from "@/features/admin/media/lib/paths";
import type { MediaWidth } from "@/features/admin/media/lib/serve";
import type { ServiceResult } from "@/services/article";

/**
 * Servicio de la biblioteca multimedia.
 *
 * Política:
 * - Solo se aceptan tipos MIME de la allowlist (`features/admin/media/lib/mime`),
 *   con un máximo de 10 MB y `alt` obligatorio.
 * - El archivo se guarda en `MEDIA_ROOT` (por defecto `storage/media`), fuera de
 *   `public/`, con nombre aleatorio y partición `AAAA/MM`.
 * - Se calcula SHA-256 del contenido; las imágenes se miden con `sharp`.
 * - Nunca se sobrescribe un archivo: el nombre incluye un UUID.
 * - El borrado comprueba referencias en artículos (destacada, HTML o OG).
 */

/**
 * Raíz absoluta del almacenamiento de medios.
 *
 * IMPORTANTE (Turbopack): la ruta se ancla a un subdirectorio **estático**
 * (`storage/media`) a propósito. Si se resuelve desde `MEDIA_ROOT` en tiempo de
 * ejecución, el trazador de archivos de Turbopack no puede acotar el acceso y
 * termina incluyendo todo el proyecto en el bundle del servidor. `MEDIA_ROOT`
 * se sigue validando: si apunta a otro directorio, se avisa en el log y se usa
 * el anclaje estático (el almacenamiento debe vivir en `storage/`).
 */
const STORAGE_DIR = path.join(process.cwd(), "storage");
const MEDIA_DIR = path.join(STORAGE_DIR, "media");

/** Ruta relativa canónica que debe declarar `MEDIA_ROOT` para respaldos. */
const EXPECTED_MEDIA_ROOT = "storage/media";

let mediaRootChecked = false;

export function mediaRoot(): string {
  if (mediaRootChecked) return MEDIA_DIR;
  mediaRootChecked = true;

  try {
    // Comparación de cadenas a propósito: `path.resolve` con un valor dinámico
    // haría que Turbopack trace todo el proyecto (ver comentario del bloque
    // anterior). Aquí solo se avisa si la configuración no coincide.
    const configured = serverEnv()
      .MEDIA_ROOT.trim()
      .replace(/\\/g, "/")
      .replace(/^\.\//, "")
      .replace(/\/+$/, "");
    if (configured !== EXPECTED_MEDIA_ROOT) {
      logger.warn(
        "MEDIA_ROOT apunta fuera de storage/media; se usará el anclaje estático",
        { configured, effective: EXPECTED_MEDIA_ROOT },
      );
    }
  } catch {
    // Env inválido: el error real se reporta cuando otra capa valide el entorno.
  }

  return MEDIA_DIR;
}

export type MediaListItem = AdminMediaRow & { url: string };

export async function listMedia(input: {
  q?: string;
  mime?: "image" | "document";
  page: number;
  pageSize: number;
}): Promise<{ rows: MediaListItem[]; total: number }> {
  const result = await findMediaForAdmin(input);
  return {
    rows: result.rows.map((row) => ({
      ...row,
      url: mediaUrlFor(row.filename),
    })),
    total: result.total,
  };
}

export async function getMediaById(id: string): Promise<AdminMediaRow | null> {
  return findMediaById(id);
}

export async function listMediaChoices(limit = 200) {
  const rows = await findMediaOptions(limit);
  return rows.map((row) => ({
    ...row,
    url: mediaUrlFor(row.filename),
  }));
}

/** Error de validación de subida con mensaje en español. */
type UploadValidation = { ok: true; file: File; alt: string; caption: string } | {
  ok: false;
  message: string;
};

function validateUpload(formData: FormData): UploadValidation {
  const file = formData.get("file");
  const alt = String(formData.get("alt") ?? "").trim();
  const caption = String(formData.get("caption") ?? "").trim();

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Selecciona un archivo para subir." };
  }
  if (!isAllowedUploadMime(file.type)) {
    return {
      ok: false,
      message: `Formato no permitido (${file.type || "desconocido"}). Se aceptan ${UPLOAD_MIME_LABEL}.`,
    };
  }
  if (!isWithinSizeLimit(file.size)) {
    return {
      ok: false,
      message: `El archivo supera el máximo de ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB (${Math.ceil(file.size / 1024)} KB).`,
    };
  }
  if (alt.length < 3) {
    return {
      ok: false,
      message:
        "El texto alternativo es obligatorio (mínimo 3 caracteres): describe el contenido de la imagen.",
    };
  }
  if (alt.length > 300) {
    return { ok: false, message: "El texto alternativo no puede superar 300 caracteres." };
  }
  if (caption.length > 500) {
    return { ok: false, message: "El pie de foto no puede superar 500 caracteres." };
  }

  return { ok: true, file, alt, caption };
}

async function writeMediaFile(
  relativePath: string,
  buffer: Buffer,
): Promise<string> {
  const absolute = resolveInsideRoot(mediaRoot(), relativePath);
  if (!absolute) {
    throw new Error("Ruta de almacenamiento inválida");
  }
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, buffer, { flag: "wx" });
  return absolute;
}

/**
 * Guarda un archivo subido por el panel.
 *
 * El archivo se escribe antes de la transacción y se elimina si la transacción
 * falla, de modo que nunca queda basura en disco ni filas sin archivo.
 */
export async function uploadMedia(
  actor: ContentActor,
  formData: FormData,
): Promise<ServiceResult<{ id: string; url: string }>> {
  const validation = validateUpload(formData);
  if (!validation.ok) return { ok: false, message: validation.message };

  const { file, alt, caption } = validation;
  const extension = extensionForMime(file.type);
  if (!extension) return { ok: false, message: "Formato no permitido." };

  const now = new Date();
  const storedName = buildStoredFilename(randomUUID().replace(/-/g, ""), extension);
  const relativePath = mediaRelativePath(now, storedName);
  const originalName = sanitizeOriginalName(file.name || storedName);

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!isWithinSizeLimit(buffer.byteLength)) {
    return { ok: false, message: "El archivo supera el tamaño máximo permitido." };
  }

  const checksum = createHash("sha256").update(buffer).digest("hex");

  let width: number | null = null;
  let height: number | null = null;
  if (isImageMime(file.type)) {
    try {
      const metadata = await sharp(buffer).metadata();
      width = metadata.width ?? null;
      height = metadata.height ?? null;
    } catch {
      return {
        ok: false,
        message: "No fue posible leer la imagen. Verifica que el archivo no esté dañado.",
      };
    }
  }

  let absolutePath: string;
  try {
    absolutePath = await writeMediaFile(relativePath, buffer);
  } catch (error) {
    logger.error("No se pudo escribir el archivo de medios", {
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      ok: false,
      message: "No fue posible guardar el archivo en el almacenamiento del servidor.",
    };
  }

  try {
    const created = await runInTransaction(async (tx) => {
      const media = await createMediaRow(tx, {
        filename: relativePath,
        originalName,
        mimeType: file.type,
        sizeBytes: buffer.byteLength,
        width,
        height,
        checksum,
        path: relativePath,
        altText: alt,
        caption: caption === "" ? null : caption,
        uploadedById: actor.id,
      });

      await writeAuditLog(tx, {
        actor,
        action: "media.upload",
        resourceType: "Media",
        resourceId: media.id,
        after: {
          filename: relativePath,
          originalName,
          mimeType: file.type,
          sizeBytes: buffer.byteLength,
          checksum,
        },
      });

      return media;
    });

    return { ok: true, data: { id: created.id, url: mediaUrlFor(relativePath) } };
  } catch (error) {
    // La fila no se creó: se retira el archivo recién escrito.
    await unlink(absolutePath).catch(() => undefined);
    logger.error("No se pudo registrar el archivo de medios", {
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      ok: false,
      message: "No fue posible registrar el archivo en la base de datos.",
    };
  }
}

export async function updateMediaMetadata(
  actor: ContentActor,
  mediaId: string,
  input: { altText: string; caption: string; credit: string },
): Promise<ServiceResult<{ id: string }>> {
  const current = await findMediaById(mediaId);
  if (!current) return { ok: false, message: "El archivo no existe." };

  const altText = input.altText.trim();
  if (altText.length < 3) {
    return {
      ok: false,
      message: "El texto alternativo es obligatorio (mínimo 3 caracteres).",
    };
  }
  if (altText.length > 300) {
    return { ok: false, message: "El texto alternativo no puede superar 300 caracteres." };
  }

  const caption = input.caption.trim();
  if (caption.length > 500) {
    return { ok: false, message: "El pie de foto no puede superar 500 caracteres." };
  }
  const credit = input.credit.trim();
  if (credit.length > 200) {
    return { ok: false, message: "El crédito no puede superar 200 caracteres." };
  }

  await runInTransaction(async (tx) => {
    await updateMediaRow(tx, mediaId, {
      altText,
      caption: caption === "" ? null : caption,
      credit: credit === "" ? null : credit,
    });
    await writeAuditLog(tx, {
      actor,
      action: "media.update",
      resourceType: "Media",
      resourceId: mediaId,
      before: {
        altText: current.altText,
        caption: current.caption,
        credit: current.credit,
      },
      after: { altText, caption, credit },
    });
  });

  return { ok: true, data: { id: mediaId } };
}

/**
 * Borra un archivo de la biblioteca solo si ningún artículo lo referencia.
 * Devuelve el detalle de las referencias cuando bloquea el borrado.
 */
export async function deleteMedia(
  actor: ContentActor,
  mediaId: string,
): Promise<ServiceResult<{ id: string; deleted: boolean }>> {
  const media = await findMediaById(mediaId);
  if (!media) return { ok: false, message: "El archivo no existe." };

  const references = await countMediaReferences(mediaId, media.filename);
  const total = references.featured + references.inContent;
  if (total > 0) {
    return {
      ok: false,
      message: `No se puede borrar: el archivo está en uso (${references.featured} imagen(es) destacada(s) y ${references.inContent} referencia(s) en contenido). Sustitúyelo antes de eliminarlo.`,
    };
  }

  await runInTransaction(async (tx) => {
    await deleteMediaRow(tx, mediaId);
    await writeAuditLog(tx, {
      actor,
      action: "media.delete",
      resourceType: "Media",
      resourceId: mediaId,
      before: {
        filename: media.filename,
        originalName: media.originalName,
        checksum: media.checksum,
      },
    });
  });

  const absolute = resolveInsideRoot(mediaRoot(), media.filename);
  if (absolute) {
    await unlink(absolute).catch((error: unknown) => {
      logger.warn("El archivo de medios no se pudo borrar del disco", {
        filename: media.filename,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  return { ok: true, data: { id: mediaId, deleted: true } };
}

export type ServedMedia = {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  originalName: string;
  checksum: string;
  sizeBytes: number;
  resized: boolean;
};

/**
 * Carga un archivo para el Route Handler `/api/media/[...path]`.
 *
 * - La ruta se valida contra `MEDIA_ROOT` (sin traversal).
 * - El tipo se toma de la base de datos, nunca del sistema de archivos.
 * - Con `width`, las imágenes se redimensionan con `sharp` (sin ampliar).
 */
export async function loadMediaForServing(
  segments: readonly string[],
  width: MediaWidth | null,
): Promise<ServedMedia | null> {
  const relative = relativeFromSegments(segments);
  if (!relative) return null;

  const media = await findMediaByFilename(relative);
  if (!media) return null;

  const absolute = resolveInsideRoot(mediaRoot(), relative);
  if (!absolute) return null;

  try {
    const fileStat = await stat(absolute);
    if (!fileStat.isFile()) return null;
  } catch {
    return null;
  }

  let buffer: Buffer;
  try {
    buffer = await readFile(absolute);
  } catch {
    return null;
  }

  let resized = false;
  if (width && isImageMime(media.mimeType)) {
    try {
      const result = await sharp(buffer)
        .resize({ width, withoutEnlargement: true, fit: "inside" })
        .toBuffer();
      buffer = result;
      resized = true;
    } catch (error) {
      logger.warn("No se pudo redimensionar la imagen; se sirve el original", {
        filename: relative,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    buffer,
    mimeType: media.mimeType,
    filename: relative,
    originalName: media.originalName,
    checksum: media.checksum,
    sizeBytes: buffer.byteLength,
    resized,
  };
}
