import {
  createRedirectRow,
  deleteRedirectRow,
  findRedirectByFromPath,
  findRedirectById,
  findRedirectsForAdmin,
  runInTransaction,
  updateRedirectRow,
  writeAuditLog,
  type AdminRedirectRow,
  type ContentActor,
} from "@/repositories/content-admin.repository";
import {
  isSelfRedirect,
  normalizeRedirectFrom,
  normalizeRedirectTo,
} from "@/features/admin/redirects/lib/paths";
import type { ServiceResult } from "@/services/article";

/**
 * Servicio de redirecciones 301/302.
 *
 * - `fromPath` debe ser una ruta interna única (empezando por `/`).
 * - `toPath` debe ser una ruta interna: nunca un dominio externo (no es un
 *   open redirect).
 * - `hits` es un contador acumulado por el sitio público; el panel solo lo
 *   muestra y lo reinicia explícitamente si hace falta.
 */

export const REDIRECT_TYPES = ["PERMANENT_301", "TEMPORARY_302"] as const;
export type RedirectTypeValue = (typeof REDIRECT_TYPES)[number];

export const REDIRECT_TYPE_LABELS: Record<RedirectTypeValue, string> = {
  PERMANENT_301: "301 · Permanente",
  TEMPORARY_302: "302 · Temporal",
};

export async function listRedirects(input: {
  q?: string;
  activeOnly?: boolean;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminRedirectRow[]; total: number }> {
  return findRedirectsForAdmin(input);
}

export async function getRedirect(id: string): Promise<AdminRedirectRow | null> {
  return findRedirectById(id);
}

export type RedirectWriteInput = {
  fromPath: string;
  toPath: string;
  type: RedirectTypeValue;
  isActive: boolean;
};

type NormalizedRedirect = {
  fromPath: string;
  toPath: string;
  type: RedirectTypeValue;
  isActive: boolean;
};

function normalizeInput(
  input: RedirectWriteInput,
): { ok: true; value: NormalizedRedirect } | { ok: false; message: string } {
  const fromPath = normalizeRedirectFrom(input.fromPath);
  if (!fromPath) {
    return {
      ok: false,
      message:
        "La ruta de origen debe empezar por «/», sin dominio, sin espacios ni query (por ejemplo /calculadoras/vieja).",
    };
  }

  const toPath = normalizeRedirectTo(input.toPath);
  if (!toPath) {
    return {
      ok: false,
      message:
        "El destino debe ser una ruta interna que empiece por «/» (este sitio no redirige a dominios externos).",
    };
  }

  if (!REDIRECT_TYPES.includes(input.type)) {
    return { ok: false, message: "El tipo de redirección no es válido." };
  }

  if (isSelfRedirect(fromPath, toPath)) {
    return {
      ok: false,
      message: "El origen y el destino no pueden ser la misma ruta.",
    };
  }

  return {
    ok: true,
    value: { fromPath, toPath, type: input.type, isActive: input.isActive },
  };
}

export async function createRedirect(
  actor: ContentActor,
  input: RedirectWriteInput,
): Promise<ServiceResult<{ id: string }>> {
  const normalized = normalizeInput(input);
  if (!normalized.ok) return { ok: false, message: normalized.message };

  const existing = await findRedirectByFromPath(normalized.value.fromPath);
  if (existing) {
    return {
      ok: false,
      message: `Ya existe una redirección para «${normalized.value.fromPath}».`,
    };
  }

  try {
    const created = await runInTransaction(async (tx) => {
      const redirect = await createRedirectRow(tx, normalized.value);
      await writeAuditLog(tx, {
        actor,
        action: "redirect.create",
        resourceType: "Redirect",
        resourceId: redirect.id,
        after: normalized.value,
      });
      return redirect;
    });
    return { ok: true, data: created };
  } catch (error) {
    return { ok: false, message: uniquenessMessage(error) };
  }
}

export async function updateRedirect(
  actor: ContentActor,
  redirectId: string,
  input: RedirectWriteInput,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findRedirectById(redirectId);
  if (!current) return { ok: false, message: "La redirección no existe." };

  const normalized = normalizeInput(input);
  if (!normalized.ok) return { ok: false, message: normalized.message };

  const existing = await findRedirectByFromPath(
    normalized.value.fromPath,
    redirectId,
  );
  if (existing) {
    return {
      ok: false,
      message: `Ya existe otra redirección para «${normalized.value.fromPath}».`,
    };
  }

  try {
    await runInTransaction(async (tx) => {
      await updateRedirectRow(tx, redirectId, normalized.value);
      await writeAuditLog(tx, {
        actor,
        action: "redirect.update",
        resourceType: "Redirect",
        resourceId: redirectId,
        before: {
          fromPath: current.fromPath,
          toPath: current.toPath,
          type: current.type,
          isActive: current.isActive,
        },
        after: normalized.value,
      });
    });
    return { ok: true, data: { id: redirectId } };
  } catch (error) {
    return { ok: false, message: uniquenessMessage(error) };
  }
}

export async function setRedirectActive(
  actor: ContentActor,
  redirectId: string,
  isActive: boolean,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findRedirectById(redirectId);
  if (!current) return { ok: false, message: "La redirección no existe." };
  if (current.isActive === isActive) {
    return {
      ok: true,
      data: { id: redirectId },
    };
  }

  await runInTransaction(async (tx) => {
    await updateRedirectRow(tx, redirectId, { isActive });
    await writeAuditLog(tx, {
      actor,
      action: isActive ? "redirect.activate" : "redirect.deactivate",
      resourceType: "Redirect",
      resourceId: redirectId,
      before: { isActive: current.isActive },
      after: { isActive },
    });
  });

  return { ok: true, data: { id: redirectId } };
}

export async function deleteRedirect(
  actor: ContentActor,
  redirectId: string,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findRedirectById(redirectId);
  if (!current) return { ok: false, message: "La redirección no existe." };

  await runInTransaction(async (tx) => {
    await deleteRedirectRow(tx, redirectId);
    await writeAuditLog(tx, {
      actor,
      action: "redirect.delete",
      resourceType: "Redirect",
      resourceId: redirectId,
      before: {
        fromPath: current.fromPath,
        toPath: current.toPath,
        type: current.type,
        hits: current.hits,
      },
    });
  });

  return { ok: true, data: { id: redirectId } };
}

function uniquenessMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  ) {
    return "Ya existe una redirección para esa ruta de origen.";
  }
  throw error;
}
