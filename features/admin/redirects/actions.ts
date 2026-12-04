"use server";

import { revalidatePath } from "next/cache";

import {
  actionFailure,
  actionSuccess,
  failureFromError,
  validationFailure,
  type AdminActionResult,
} from "@/features/admin/lib/action-result";
import {
  redirectFormSchema,
  redirectIdSchema,
  redirectToggleSchema,
  type RedirectFormValues,
} from "@/features/admin/redirects/schemas";
import { getRequestContext } from "@/lib/auth/request-context";
import { assertPermission } from "@/lib/auth/session";
import type { ContentActor } from "@/repositories/content-admin.repository";
import {
  createRedirect,
  deleteRedirect,
  setRedirectActive,
  updateRedirect,
} from "@/services/redirect";

/**
 * Server Actions de redirecciones.
 *
 * `proxy.ts` consulta las redirecciones activas para responder 301/302; tras
 * cada mutación se invalida la raíz para que el cambio se aplique en la próxima
 * petición al panel (el proxy no almacena en caché propia).
 */

async function currentActor(user: {
  id: string;
  email: string;
}): Promise<ContentActor> {
  const context = await getRequestContext();
  return {
    id: user.id,
    email: user.email,
    ipHash: context.ipHash,
    userAgent: context.userAgent,
  };
}

function revalidateRedirects(): void {
  revalidatePath("/admin/redirecciones");
  // Las redirecciones afectan a todas las rutas del sitio.
  revalidatePath("/", "layout");
}

export async function createRedirectAction(
  values: RedirectFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("redirect.manage");
    const parsed = redirectFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await createRedirect(actor, parsed.data);
    if (!result.ok) return actionFailure(result.message);

    revalidateRedirects();
    return actionSuccess("Redirección creada.", result.data);
  } catch (error) {
    return failureFromError(error, "createRedirectAction");
  }
}

export async function updateRedirectAction(
  redirectId: string,
  values: RedirectFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("redirect.manage");
    const idParsed = redirectIdSchema.safeParse({ id: redirectId });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const parsed = redirectFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await updateRedirect(actor, idParsed.data.id, parsed.data);
    if (!result.ok) return actionFailure(result.message);

    revalidateRedirects();
    return actionSuccess("Redirección actualizada.", result.data);
  } catch (error) {
    return failureFromError(error, "updateRedirectAction");
  }
}

export async function toggleRedirectAction(input: {
  id: string;
  isActive: boolean;
}): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("redirect.manage");
    const parsed = redirectToggleSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await setRedirectActive(
      actor,
      parsed.data.id,
      parsed.data.isActive,
    );
    if (!result.ok) return actionFailure(result.message);

    revalidateRedirects();
    return actionSuccess(
      parsed.data.isActive
        ? "Redirección activada."
        : "Redirección desactivada.",
      result.data,
    );
  } catch (error) {
    return failureFromError(error, "toggleRedirectAction");
  }
}

export async function deleteRedirectAction(
  redirectId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("redirect.manage");
    const parsed = redirectIdSchema.safeParse({ id: redirectId });
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await deleteRedirect(actor, parsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidateRedirects();
    return actionSuccess("Redirección eliminada.", result.data);
  } catch (error) {
    return failureFromError(error, "deleteRedirectAction");
  }
}
