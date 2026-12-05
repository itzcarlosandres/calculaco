/**
 * Sinónimos y palabras clave adicionales por calculadora.
 *
 * Permiten que un usuario encuentre la herramienta con el término que usa en su
 * día a día («aguinaldo», «finiquito», «4x1000», «retefuente») aunque no sea el
 * nombre técnico del producto. Las claves son los slugs registrados.
 */
export const CALCULATOR_ALIASES: Record<string, string[]> = {
  "liquidacion-laboral": [
    "liquidacion",
    "finiquito",
    "retiro",
    "renuncia",
    "terminacion contrato",
    "prestaciones",
  ],
  "prima-de-servicios": [
    "prima",
    "aguinaldo",
    "prima de navidad",
    "prima semestral",
    "bonificacion",
  ],
  cesantias: ["cesantia", "auxilio de cesantia", "fondo de cesantias", "cesantias"],
  "intereses-de-cesantias": ["intereses", "interes cesantias", "rendimiento cesantias"],
  vacaciones: ["vacaciones", "descanso", "dias de vacaciones", "compensacion vacaciones"],
  "horas-extras": ["hora extra", "horas extra", "overtime", "sobretiempo", "extra"],
  "recargos-nocturnos": ["recargo nocturno", "nocturno", "noche", "hora nocturna"],
  "recargos-dominicales-festivos": [
    "dominical",
    "festivo",
    "domingo",
    "recargo festivo",
  ],
  "salario-neto": ["sueldo neto", "salario neto", "neto", "descuentos", "nomina"],
  "salud-y-pension": [
    "salud",
    "pension",
    "aportes salud",
    "aportes pension",
    "seguridad social",
    "ibc",
    "planilla pila",
  ],
  "salario-integral": ["salario integral", "integral", "factor prestacional"],
  "seguridad-social": [
    "aportes",
    "seguridad social",
    "salud",
    "pension",
    "arl",
    "caja de compensacion",
  ],
  incapacidades: ["incapacidad", "enfermedad", "licencia medica", "accidente laboral"],
  "indemnizacion-por-despido": [
    "indemnizacion",
    "despido",
    "despido injustificado",
    "finiquito",
  ],
  "valor-hora-laboral": ["valor hora", "hora laboral", "tarifa hora", "sueldo por hora"],
  "aportes-independientes": [
    "independiente",
    "freelance",
    "contratista",
    "aportes independiente",
    "ibc",
  ],
  prestamos: ["prestamo", "credito", "creditos", "financiacion", "deuda", "cuota"],
  "simulador-de-cuotas": ["cuotas", "simulador", "simulacion de credito", "plazos"],
  "interes-simple": ["interes simple", "interes", "usura"],
  "interes-compuesto": ["interes compuesto", "capitalizacion"],
  "conversor-de-tasas": ["tasa", "tasas", "ea", "efectiva anual", "nominal", "periodica"],
  ahorro: ["ahorro", "ahorrar", "meta de ahorro", "alcancia"],
  amortizacion: ["amortizacion", "tabla de amortizacion", "abono a capital"],
  descuentos: ["descuento", "rebaja", "promocion", "oferta", "precio final"],
  porcentajes: ["porcentaje", "porcentajes", "regla de porcentaje", "tanto por ciento"],
  rentabilidad: ["rentabilidad", "inversion", "rendimiento", "roi", "utilidad"],
  inflacion: ["inflacion", "ipc", "poder adquisitivo", "costo de vida"],
  iva: ["iva", "impuesto", "impuesto al valor agregado", "19"],
  "gmf-4x1000": ["gmf", "4x1000", "cuatro por mil", "gravamen", "movimientos financieros"],
  "uvt-a-pesos": ["uvt", "unidad de valor tributario", "uvt a pesos"],
  "pesos-a-uvt": ["uvt", "pesos a uvt", "unidad de valor tributario"],
  "retencion-en-la-fuente": ["retencion", "retefuente", "retencion en la fuente"],
  edad: ["edad", "cumpleanos", "anos cumplidos", "fecha de nacimiento"],
  "dias-entre-fechas": ["dias entre fechas", "diferencia de fechas", "plazo", "calendario"],
  "dias-habiles": ["dias habiles", "habiles", "plazo legal", "dias calendario"],
  "festivos-colombianos": ["festivos", "calendario festivos", "dias festivos", "puente"],
  "conversor-de-unidades": [
    "unidades",
    "conversor",
    "metros",
    "kilogramos",
    "libras",
    "temperatura",
    "celsius",
  ],
  "regla-de-tres": ["regla de tres", "proporcion", "regla de 3"],
};

/** Palabras clave adicionales por categoría (para búsquedas amplias). */
export const CATEGORY_ALIASES: Record<string, string[]> = {
  laboral: ["trabajo", "nomina", "empleado", "prestaciones", "salario"],
  financiera: ["credito", "dinero", "inversion", "ahorro", "banco"],
  tributaria: ["impuestos", "dian", "tributos", "iva", "uvt"],
  herramientas: ["utilidades", "fechas", "conversores", "calculos"],
};
