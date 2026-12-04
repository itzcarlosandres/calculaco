/**
 * Tipos de los resultados de las Server Actions de IA.
 *
 * Viven fuera de los archivos `"use server"` porque esos módulos solo pueden
 * exportar funciones asíncronas.
 */

export type AiActionStatus = "idle" | "success" | "warning" | "error";

export type AiActionState = {
  status: AiActionStatus;
  message: string;
  fieldErrors?: Record<string, string>;
  /** Detalle adicional por línea (temas inválidos, duplicados del lote…). */
  details?: string[];
  jobId?: string;
  jobIds?: string[];
  counts?: {
    created: number;
    duplicated: number;
    invalid: number;
  };
  /** Resultado de «Probar conexión». */
  connection?: {
    ok: boolean;
    latencyMs?: number;
    model?: string;
    sample?: string | null;
    code?: string;
  };
};

export const EMPTY_AI_ACTION_STATE: AiActionState = {
  status: "idle",
  message: "",
};

export type NavItem = {
  href: string;
  label: string;
};
