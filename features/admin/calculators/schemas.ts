import { isRegisteredEngineKey } from "@/calculators/registry";

import { calculatorFormSchema as baseCalculatorFormSchema } from "./form-schema";

/**
 * Esquema de servidor del formulario de calculadora.
 *
 * Igual que el esquema de cliente, pero exige que `engineKey` exista en
 * `calculators/registry.ts`. Se ejecuta en la Server Action: el panel solo asocia
 * motores registrados y nunca ejecuta código introducido desde la interfaz.
 */
export const calculatorServerSchema = baseCalculatorFormSchema.superRefine(
  (data, ctx) => {
    if (!isRegisteredEngineKey(data.engineKey)) {
      ctx.addIssue({
        code: "custom",
        path: ["engineKey"],
        message: "Selecciona un motor registrado en el catálogo.",
      });
    }
  },
);

export type { CalculatorFormValues } from "./form-schema";
export {
  calculatorFormSchema,
  calculatorStatusLabels,
  calculatorStatusValues,
  emptyCalculatorValues,
} from "./form-schema";
