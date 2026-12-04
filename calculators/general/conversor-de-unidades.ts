import { z } from "zod";

import type { CalcResult, CalculatorDefinition, FieldOption } from "../types";
import { roundSignificant } from "./shared";

/**
 * Conversor de unidades con factores exactos.
 *
 * Categorías lineales: longitud, masa, área, volumen, velocidad, tiempo y datos
 * digitales. La temperatura usa fórmulas afines (no un factor multiplicativo).
 * No convierte monedas: las divisas requieren la TRM del día y no se soportan.
 */

type UnitCategoryId =
  | "longitud"
  | "masa"
  | "temperatura"
  | "area"
  | "volumen"
  | "velocidad"
  | "tiempo"
  | "datos";

type UnitDef = {
  id: string;
  label: string;
  symbol: string;
  /** Factor exacto hacia la unidad base de la categoría (solo lineales). */
  toBase: number;
};

type LinearCategory = {
  id: Exclude<UnitCategoryId, "temperatura">;
  name: string;
  baseSymbol: string;
  units: UnitDef[];
};

const LONGITUD: LinearCategory = {
  id: "longitud",
  name: "Longitud",
  baseSymbol: "m",
  units: [
    { id: "mm", label: "Milímetro", symbol: "mm", toBase: 0.001 },
    { id: "cm", label: "Centímetro", symbol: "cm", toBase: 0.01 },
    { id: "m", label: "Metro", symbol: "m", toBase: 1 },
    { id: "km", label: "Kilómetro", symbol: "km", toBase: 1000 },
    { id: "in", label: "Pulgada", symbol: "in", toBase: 0.0254 },
    { id: "ft", label: "Pie", symbol: "ft", toBase: 0.3048 },
    { id: "yd", label: "Yarda", symbol: "yd", toBase: 0.9144 },
    { id: "mi", label: "Milla", symbol: "mi", toBase: 1609.344 },
  ],
};

const MASA: LinearCategory = {
  id: "masa",
  name: "Masa",
  baseSymbol: "kg",
  units: [
    { id: "mg", label: "Miligramo", symbol: "mg", toBase: 0.000001 },
    { id: "g", label: "Gramo", symbol: "g", toBase: 0.001 },
    { id: "kg", label: "Kilogramo", symbol: "kg", toBase: 1 },
    { id: "t", label: "Tonelada métrica", symbol: "t", toBase: 1000 },
    { id: "oz", label: "Onza", symbol: "oz", toBase: 0.028349523125 },
    { id: "lb", label: "Libra", symbol: "lb", toBase: 0.45359237 },
    { id: "short-ton", label: "Tonelada corta (EE. UU.)", symbol: "ton", toBase: 907.18474 },
  ],
};

const AREA: LinearCategory = {
  id: "area",
  name: "Área",
  baseSymbol: "m²",
  units: [
    { id: "mm2", label: "Milímetro cuadrado", symbol: "mm²", toBase: 0.000001 },
    { id: "cm2", label: "Centímetro cuadrado", symbol: "cm²", toBase: 0.0001 },
    { id: "m2", label: "Metro cuadrado", symbol: "m²", toBase: 1 },
    { id: "km2", label: "Kilómetro cuadrado", symbol: "km²", toBase: 1_000_000 },
    { id: "ha", label: "Hectárea", symbol: "ha", toBase: 10_000 },
    { id: "in2", label: "Pulgada cuadrada", symbol: "in²", toBase: 0.00064516 },
    { id: "ft2", label: "Pie cuadrado", symbol: "ft²", toBase: 0.09290304 },
    { id: "yd2", label: "Yarda cuadrada", symbol: "yd²", toBase: 0.83612736 },
    { id: "ac", label: "Acre", symbol: "ac", toBase: 4046.8564224 },
  ],
};

const VOLUMEN: LinearCategory = {
  id: "volumen",
  name: "Volumen",
  baseSymbol: "L",
  units: [
    { id: "ml", label: "Mililitro", symbol: "ml", toBase: 0.001 },
    { id: "cm3", label: "Centímetro cúbico", symbol: "cm³", toBase: 0.001 },
    { id: "l", label: "Litro", symbol: "L", toBase: 1 },
    { id: "m3", label: "Metro cúbico", symbol: "m³", toBase: 1000 },
    { id: "in3", label: "Pulgada cúbica", symbol: "in³", toBase: 0.016387064 },
    { id: "ft3", label: "Pie cúbico", symbol: "ft³", toBase: 28.316846592 },
    { id: "gal-us", label: "Galón estadounidense", symbol: "gal (US)", toBase: 3.785411784 },
    { id: "floz-us", label: "Onza líquida estadounidense", symbol: "fl oz (US)", toBase: 0.0295735295625 },
    { id: "gal-uk", label: "Galón imperial", symbol: "gal (UK)", toBase: 4.54609 },
  ],
};

const VELOCIDAD: LinearCategory = {
  id: "velocidad",
  name: "Velocidad",
  baseSymbol: "m/s",
  units: [
    { id: "mps", label: "Metro por segundo", symbol: "m/s", toBase: 1 },
    { id: "kmh", label: "Kilómetro por hora", symbol: "km/h", toBase: 1000 / 3600 },
    { id: "mph", label: "Milla por hora", symbol: "mph", toBase: 0.44704 },
    { id: "kn", label: "Nudo", symbol: "kn", toBase: 1852 / 3600 },
  ],
};

const TIEMPO: LinearCategory = {
  id: "tiempo",
  name: "Tiempo",
  baseSymbol: "s",
  units: [
    { id: "ms", label: "Milisegundo", symbol: "ms", toBase: 0.001 },
    { id: "s", label: "Segundo", symbol: "s", toBase: 1 },
    { id: "min", label: "Minuto", symbol: "min", toBase: 60 },
    { id: "h", label: "Hora", symbol: "h", toBase: 3600 },
    { id: "d", label: "Día", symbol: "d", toBase: 86_400 },
    { id: "sem", label: "Semana", symbol: "sem", toBase: 604_800 },
    { id: "year", label: "Año de 365 días", symbol: "año", toBase: 31_536_000 },
  ],
};

const DATOS: LinearCategory = {
  id: "datos",
  name: "Datos digitales",
  baseSymbol: "B",
  units: [
    { id: "bit", label: "Bit", symbol: "bit", toBase: 0.125 },
    { id: "B", label: "Byte", symbol: "B", toBase: 1 },
    { id: "kB", label: "Kilobyte (decimal, 1000 B)", symbol: "kB", toBase: 1000 },
    { id: "KiB", label: "Kibibyte (binario, 1024 B)", symbol: "KiB", toBase: 1024 },
    { id: "MB", label: "Megabyte (decimal)", symbol: "MB", toBase: 1_000_000 },
    { id: "MiB", label: "Mebibyte (binario)", symbol: "MiB", toBase: 1_048_576 },
    { id: "GB", label: "Gigabyte (decimal)", symbol: "GB", toBase: 1_000_000_000 },
    { id: "GiB", label: "Gibibyte (binario)", symbol: "GiB", toBase: 1_073_741_824 },
    { id: "TB", label: "Terabyte (decimal)", symbol: "TB", toBase: 1_000_000_000_000 },
    { id: "TiB", label: "Tebibyte (binario)", symbol: "TiB", toBase: 1_099_511_627_776 },
  ],
};

const LINEAR_CATEGORIES: LinearCategory[] = [
  LONGITUD,
  MASA,
  AREA,
  VOLUMEN,
  VELOCIDAD,
  TIEMPO,
  DATOS,
];

const TEMPERATURE_UNITS: UnitDef[] = [
  { id: "celsius", label: "Grado Celsius", symbol: "°C", toBase: 1 },
  { id: "fahrenheit", label: "Grado Fahrenheit", symbol: "°F", toBase: 1 },
  { id: "kelvin", label: "Kelvin", symbol: "K", toBase: 1 },
];

const CATEGORY_NAMES: Record<UnitCategoryId, string> = {
  longitud: LONGITUD.name,
  masa: MASA.name,
  temperatura: "Temperatura",
  area: AREA.name,
  volumen: VOLUMEN.name,
  velocidad: VELOCIDAD.name,
  tiempo: TIEMPO.name,
  datos: DATOS.name,
};

const ALL_UNITS: Array<{ category: UnitCategoryId; unit: UnitDef }> = [
  ...LINEAR_CATEGORIES.flatMap((category) =>
    category.units.map((unit) => ({ category: category.id, unit })),
  ),
  ...TEMPERATURE_UNITS.map((unit) => ({
    category: "temperatura" as const,
    unit,
  })),
];

const UNIT_OPTIONS: FieldOption[] = ALL_UNITS.map(({ category, unit }) => ({
  value: unit.id,
  label: `${unit.label} (${unit.symbol}) — ${CATEGORY_NAMES[category]}`,
}));

function findUnit(categoryId: UnitCategoryId, unitId: string): UnitDef | null {
  if (categoryId === "temperatura") {
    return TEMPERATURE_UNITS.find((unit) => unit.id === unitId) ?? null;
  }
  const category = LINEAR_CATEGORIES.find((item) => item.id === categoryId);
  if (!category) return null;
  return category.units.find((unit) => unit.id === unitId) ?? null;
}

function toCelsius(value: number, unitId: string): number | null {
  switch (unitId) {
    case "celsius":
      return value;
    case "fahrenheit":
      return ((value - 32) * 5) / 9;
    case "kelvin":
      return value - 273.15;
    default:
      return null;
  }
}

function fromCelsius(celsius: number, unitId: string): number | null {
  switch (unitId) {
    case "celsius":
      return celsius;
    case "fahrenheit":
      return (celsius * 9) / 5 + 32;
    case "kelvin":
      return celsius + 273.15;
    default:
      return null;
  }
}

function temperatureFormula(fromId: string, toId: string): string {
  if (fromId === toId) return "misma unidad: no hay cambio";
  const key = `${fromId}->${toId}`;
  const formulas: Record<string, string> = {
    "celsius->fahrenheit": "°F = °C × 9/5 + 32",
    "celsius->kelvin": "K = °C + 273,15",
    "fahrenheit->celsius": "°C = (°F − 32) × 5/9",
    "fahrenheit->kelvin": "K = (°F − 32) × 5/9 + 273,15",
    "kelvin->celsius": "°C = K − 273,15",
    "kelvin->fahrenheit": "°F = (K − 273,15) × 9/5 + 32",
  };
  return formulas[key] ?? "fórmula de conversión de temperatura";
}

export type ConversionOutcome =
  | {
      ok: true;
      value: number;
      factor: number | null;
      formula: string;
      from: UnitDef;
      to: UnitDef;
    }
  | { ok: false; message: string };

/**
 * Convierte un valor entre unidades de la misma categoría.
 * Devuelve un error descriptivo (sin NaN ni Infinity) si las unidades no
 * pertenecen a la categoría o si la temperatura está bajo el cero absoluto.
 */
export function convertUnits(
  categoryId: UnitCategoryId,
  value: number,
  fromId: string,
  toId: string,
): ConversionOutcome {
  if (!Number.isFinite(value)) {
    return { ok: false, message: "El valor a convertir no es un número válido." };
  }

  const from = findUnit(categoryId, fromId);
  const to = findUnit(categoryId, toId);

  if (!from || !to) {
    return {
      ok: false,
      message: `La unidad seleccionada no pertenece a la categoría «${CATEGORY_NAMES[categoryId]}». Elige unidades de la misma categoría.`,
    };
  }

  if (categoryId === "temperatura") {
    const celsius = toCelsius(value, from.id);
    if (celsius === null) {
      return { ok: false, message: "La unidad de temperatura no es válida." };
    }
    if (celsius < -273.15 - 1e-9) {
      return {
        ok: false,
        message:
          "La temperatura está por debajo del cero absoluto (−273,15 °C o 0 K), que no existe físicamente.",
      };
    }
    const result = fromCelsius(celsius, to.id);
    if (result === null || !Number.isFinite(result)) {
      return { ok: false, message: "No fue posible convertir la temperatura." };
    }
    return {
      ok: true,
      value: roundSignificant(result),
      factor: null,
      formula: temperatureFormula(from.id, to.id),
      from,
      to,
    };
  }

  const factor = from.toBase / to.toBase;
  const result = value * factor;
  if (!Number.isFinite(result)) {
    return {
      ok: false,
      message: "El resultado excede el rango numérico admitido por la calculadora.",
    };
  }

  return {
    ok: true,
    value: roundSignificant(result),
    factor: roundSignificant(factor),
    formula: `resultado = valor × ${roundSignificant(from.toBase)} ÷ ${roundSignificant(to.toBase)}`,
    from,
    to,
  };
}

const categoriaSchema = z.enum([
  "longitud",
  "masa",
  "temperatura",
  "area",
  "volumen",
  "velocidad",
  "tiempo",
  "datos",
]);

const inputSchema = z.object({
  categoria: categoriaSchema,
  valor: z.coerce
    .number()
    .finite()
    .min(-1_000_000_000_000_000)
    .max(1_000_000_000_000_000),
  unidadOrigen: z.string().trim().min(1, "Selecciona la unidad de origen."),
  unidadDestino: z.string().trim().min(1, "Selecciona la unidad de destino."),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input): CalcResult {
  const notes = [
    "Los factores de longitud, masa, área, volumen, velocidad y datos digitales son exactos por definición internacional (pulgada = 25,4 mm, libra = 0,45359237 kg, galón imperial = 4,54609 L, nudo = 1852 m/h).",
    "En datos digitales, las unidades decimales (kB, MB, GB, TB) usan potencias de 1000 y las binarias (KiB, MiB, GiB, TiB) potencias de 1024.",
    "El año de tiempo equivale a 365 días por convención; no representa un año calendario con años bisiestos.",
    "El resultado se muestra con hasta 12 cifras significativas para evitar artefactos de punto flotante; internamente los factores no se redondean.",
  ];

  const currencyWarning: CalcResult["warnings"][number] = {
    message:
      "Esta calculadora no convierte monedas (divisas): convertir pesos colombianos a otra moneda requiere la TRM del día y no se soporta aquí.",
    severity: "info",
  };

  const outcome = convertUnits(
    input.categoria,
    input.valor,
    input.unidadOrigen,
    input.unidadDestino,
  );

  if (!outcome.ok) {
    return {
      headline: [],
      breakdown: [],
      notes,
      warnings: [
        currencyWarning,
        { message: outcome.message, severity: "danger" },
      ],
    };
  }

  return {
    headline: [
      {
        label: `Resultado en ${outcome.to.label} (${outcome.to.symbol})`,
        value: outcome.value,
        format: "number",
        emphasis: "primary",
        hint: `${input.valor} ${outcome.from.symbol} = ${outcome.value} ${outcome.to.symbol}`,
      },
      {
        label: "Unidad de origen",
        value: `${outcome.from.label} (${outcome.from.symbol})`,
        format: "text",
      },
      {
        label: "Categoría",
        value: CATEGORY_NAMES[input.categoria],
        format: "text",
      },
    ],
    breakdown: [
      {
        label: "Valor original",
        value: `${input.valor} ${outcome.from.symbol}`,
        format: "text",
      },
      ...(outcome.factor !== null
        ? [
            {
              label: "Factor de conversión",
              value: `${outcome.factor} ${outcome.to.symbol} por ${outcome.from.symbol}`,
              format: "text" as const,
            },
          ]
        : []),
      {
        label: "Fórmula aplicada",
        value: outcome.formula,
        format: "text",
      },
      {
        label: "Resultado",
        value: `${outcome.value} ${outcome.to.symbol}`,
        format: "text",
        total: true,
      },
    ],
    notes,
    warnings: [currencyWarning],
    summary: `${input.valor} ${outcome.from.symbol} = ${outcome.value} ${outcome.to.symbol} (${CATEGORY_NAMES[input.categoria]}).`,
  };
}

export const conversorDeUnidadesCalculator: CalculatorDefinition<Input> = {
  slug: "conversor-de-unidades",
  category: "herramientas",
  name: "Conversor de unidades",
  shortDescription:
    "Convierte longitud, masa, temperatura, área, volumen, velocidad, tiempo y datos digitales con factores exactos.",
  intro:
    "Convierte entre unidades de medida con factores exactos: longitud, masa, temperatura, área, volumen, velocidad, tiempo y datos digitales. Está pensado para tareas cotidianas y técnicas en Colombia. No incluye conversión de monedas: las divisas necesitan la TRM del día y quedan fuera del alcance de la herramienta.",
  heading: "Conversor de unidades exacto",
  icon: "Ruler",
  engineKey: "unit-converter",
  fields: [
    {
      name: "categoria",
      label: "Categoría",
      type: "select",
      required: true,
      defaultValue: "longitud",
      options: (
        Object.entries(CATEGORY_NAMES) as Array<[UnitCategoryId, string]>
      ).map(([value, label]) => ({ value, label })),
    },
    {
      name: "valor",
      label: "Valor a convertir",
      type: "number",
      required: true,
      defaultValue: 1,
      help: "Puede ser negativo, excepto en temperaturas bajo el cero absoluto.",
    },
    {
      name: "unidadOrigen",
      label: "Unidad de origen",
      type: "select",
      required: true,
      defaultValue: "m",
      options: UNIT_OPTIONS,
      help: "Debe pertenecer a la categoría seleccionada.",
    },
    {
      name: "unidadDestino",
      label: "Unidad de destino",
      type: "select",
      required: true,
      defaultValue: "km",
      options: UNIT_OPTIONS,
      help: "Debe pertenecer a la categoría seleccionada.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Unidades lineales",
      expression: "resultado = valor × factor_origen ÷ factor_destino",
      explanation:
        "Cada unidad tiene un factor exacto hacia la unidad base de su categoría (metro, kilogramo, metro cuadrado, litro, metro por segundo, segundo o byte).",
    },
    {
      title: "Temperatura Celsius ↔ Fahrenheit",
      expression: "°F = °C × 9/5 + 32; °C = (°F − 32) × 5/9",
      explanation:
        "La temperatura no se convierte con un factor: se aplica la ecuación lineal de cada escala.",
    },
    {
      title: "Temperatura ↔ Kelvin",
      expression: "K = °C + 273,15; °C = K − 273,15",
      explanation:
        "El kelvin usa la misma escala que el Celsius desplazada 273,15 unidades; el cero absoluto es 0 K = −273,15 °C.",
    },
    {
      title: "Datos digitales",
      expression: "1 kB = 1000 B; 1 KiB = 1024 B",
      explanation:
        "Las unidades decimales (kB, MB, GB) y las binarias (KiB, MiB, GiB) son distintas: revisa cuál usa el fabricante o el sistema operativo.",
    },
  ],
  examples: [
    {
      title: "25 grados Celsius a Fahrenheit",
      inputs: {
        categoria: "temperatura",
        valor: 25,
        unidadOrigen: "celsius",
        unidadDestino: "fahrenheit",
      },
      result: "77 °F",
      explanation: "25 × 9/5 + 32 = 77.",
    },
    {
      title: "1 milla a kilómetros",
      inputs: {
        categoria: "longitud",
        valor: 1,
        unidadOrigen: "mi",
        unidadDestino: "km",
      },
      result: "1,609344 km",
      explanation: "1 milla = 1609,344 m = 1,609344 km (factor exacto).",
    },
    {
      title: "1 gigabyte decimal a mebibytes",
      inputs: {
        categoria: "datos",
        valor: 1,
        unidadOrigen: "GB",
        unidadDestino: "MiB",
      },
      result: "953,674316406 MiB",
      explanation: "1 GB = 1000 MB = 1 000 000 000 B; 1 MiB = 1 048 576 B.",
    },
    {
      title: "1 libra a kilogramos",
      inputs: {
        categoria: "masa",
        valor: 1,
        unidadOrigen: "lb",
        unidadDestino: "kg",
      },
      result: "0,45359237 kg",
      explanation: "La libra internacional equivale exactamente a 0,45359237 kg.",
    },
  ],
  faqs: [
    {
      question: "¿Por qué no convierte monedas?",
      answer:
        "Porque una conversión de divisas no es una unidad física: depende de la TRM (tasa representativa del mercado) del día y de la fuente oficial. Para no inventar tasas, esta herramienta no convierte monedas.",
    },
    {
      question: "¿Los factores de conversión son exactos?",
      answer:
        "Sí. Las unidades de longitud, masa, área, volumen, velocidad y datos digitales se basan en definiciones internacionales exactas (por ejemplo, 1 pulgada = 25,4 mm y 1 libra = 0,45359237 kg). La temperatura usa las ecuaciones de las escalas.",
    },
    {
      question: "¿Cuál es la diferencia entre kB y KiB?",
      answer:
        "kB es un kilobyte decimal: 1000 bytes. KiB es un kibibyte binario: 1024 bytes. Los sistemas operativos suelen mostrar GiB aunque la etiqueta diga GB, por eso un disco de 1 TB aparece con menos capacidad.",
    },
    {
      question: "¿Puedo convertir entre categorías distintas?",
      answer:
        "No. La herramienta exige que la unidad de origen y la de destino pertenezcan a la misma categoría; si no, muestra una advertencia en lugar de un resultado sin sentido.",
    },
    {
      question: "¿Por qué el resultado tiene muchos decimales?",
      answer:
        "Algunos factores exactos generan decimales largos o periódicos (por ejemplo, kilogramos a libras). El resultado se muestra con hasta 12 cifras significativas para evitar artefactos de punto flotante.",
    },
    {
      question: "¿Convierte temperaturas bajo el cero absoluto?",
      answer:
        "No. Si el valor equivale a menos de −273,15 °C (0 K), la calculadora lo rechaza porque esa temperatura no existe físicamente.",
    },
  ],
  sources: [
    {
      label: "Sistema Internacional de Unidades (SI)",
      normativeRef:
        "Definiciones de las unidades base y prefijos decimales (kilo = 1000, mega = 10⁶, giga = 10⁹).",
    },
    {
      label: "Definiciones internacionales de unidades anglosajonas",
      normativeRef:
        "Pulgada = 25,4 mm exactos; libra internacional = 0,45359237 kg; galón imperial = 4,54609 L; nudo = 1852 m/h.",
    },
    {
      label: "Escalas termométricas Celsius, Fahrenheit y Kelvin",
      normativeRef:
        "Ecuaciones de conversión lineal entre escalas; cero absoluto = 0 K = −273,15 °C.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["regla-de-tres", "porcentajes", "dias-entre-fechas"],
};
