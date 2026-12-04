"use server";

import { getRequestContext } from "@/lib/auth/request-context";
import {
  submitContactMessage,
  type ContactFormState,
} from "@/services/public/contact.service";

/**
 * Server Action del formulario de contacto.
 *
 * Obtiene el contexto de la petición (IP hasheada en memoria, user-agent) y
 * delega la validación, el honeypot, el rate limit y la persistencia en
 * `services/public/contact.service.ts`.
 */
export async function submitContactAction(
  previousState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  // El estado previo no altera la validación; se recibe por la firma de
  // `useActionState` y se conserva para que el formulario pueda repoblarse.
  void previousState;

  const context = await getRequestContext();
  return submitContactMessage(formData, context);
}
