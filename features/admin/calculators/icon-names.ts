import { CALCULATOR_ICONS } from "@/features/calculators/icon-map";

/**
 * Nombres de iconos admitidos para calculadoras y categorías.
 *
 * Se deriva del mapa explícito (`features/calculators/icon-map.tsx`) para no
 * duplicar la lista. Este módulo es seguro en cliente: solo importa el mapa de
 * iconos, nunca el registro de motores de cálculo.
 */
export const CALCULATOR_ICON_NAMES: string[] = Object.keys(CALCULATOR_ICONS).sort();
