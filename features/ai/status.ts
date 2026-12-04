import type { BadgeTone } from "@/features/admin/format";
import type { AIProviderAdminView } from "@/lib/ai/settings";

/**
 * Etiqueta del estado del proveedor de IA para el panel. Módulo puro: lo usan
 * Server Components y no arrastra Prisma al cliente.
 */

export type ProviderStatus = {
  label: string;
  tone: BadgeTone;
  description: string;
};

export function providerStatusLabel(
  provider: AIProviderAdminView | null,
): ProviderStatus {
  if (!provider) {
    return {
      label: "Sin inicializar",
      tone: "destructive",
      description:
        "No existe la fila del proveedor en la base de datos. Ejecuta el seed del proyecto.",
    };
  }

  if (provider.configured) {
    return {
      label: "Configurada y habilitada",
      tone: "success",
      description:
        "Hay una API key legible y el proveedor está habilitado. El worker puede procesar la cola.",
    };
  }

  switch (provider.issue) {
    case "no-key":
      return {
        label: "No configurada",
        tone: "warning",
        description:
          "Falta la API key. Los trabajos quedan en cola y el worker no llama a la red.",
      };
    case "unreadable-key":
      return {
        label: "Clave ilegible",
        tone: "destructive",
        description:
          "La API key guardada no se pudo descifrar con las claves actuales. Vuelve a guardarla.",
      };
    case "invalid-base-url":
      return {
        label: "URL inválida",
        tone: "destructive",
        description:
          "La URL base configurada no es válida. Corrígela en Configuración.",
      };
    case "disabled":
      return {
        label: "Deshabilitada",
        tone: "warning",
        description:
          "Hay una API key, pero el proveedor está deshabilitado. Actívalo para generar.",
      };
    default:
      return {
        label: "No configurada",
        tone: "warning",
        description:
          "Configura la API key y habilita el proveedor para generar contenido.",
      };
  }
}
