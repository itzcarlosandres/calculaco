import type { SeedLegalParameter } from "./types";

/**
 * Parámetros legales y económicos de Colombia — vigencias 2024, 2025 y 2026.
 *
 * Regla: cada versión VERIFIED cita la URL oficial que se consultó con éxito
 * (HTTP 200) y la referencia normativa exacta. Lo que no pudo corroborarse
 * queda PENDING_REVIEW con `value: null` y una `changeNote` que explica el
 * vacío. No se inventan cifras, decretos ni URLs.
 *
 * Fecha de verificación de todo el archivo: 2026-12-03 (America/Bogota).
 * Detalle de evidencia y método: docs/LEGAL-PARAMS.md
 */

const VERIFIED_AT = "2026-12-03";

/* URLs oficiales consultadas (todas respondieron HTTP 200 el 2026-12-03). */
const URL_DECRETO_2292_2023 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_2292_2023.htm";
const URL_DECRETO_1572_2024 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1572_2024.htm";
const URL_DECRETO_1469_2025 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1469_2025.htm";
const URL_DECRETO_0159_2026 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_0159_2026.htm";
const URL_DECRETO_2293_2023 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_2293_2023.htm";
const URL_DECRETO_1573_2024 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1573_2024.htm";
const URL_DECRETO_1470_2025 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1470_2025.htm";
const URL_LEY_2101_2021 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/ley_2101_2021.htm";
const URL_DECRETO_1772_1994 =
  "https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1772_1994.htm";
const URL_CST_PR004 =
  "http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr004.html";
const URL_CST_PR005 =
  "http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr005.html";
const URL_CST_PR006 =
  "http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr006.html";
const URL_CST_PR008 =
  "http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr008.html";
const URL_CST_PR010 =
  "http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr010.html";
const URL_LEY_100_PR004 =
  "http://www.secretariasenado.gov.co/senado/basedoc/ley_0100_1993_pr004.html";
const URL_LEY_797_2003 =
  "http://www.secretariasenado.gov.co/senado/basedoc/ley_0797_2003.html";
const URL_LEY_2466_2025 =
  "http://www.secretariasenado.gov.co/senado/basedoc/ley_2466_2025.html";
const URL_ET_PR019 =
  "http://www.secretariasenado.gov.co/senado/basedoc/estatuto_tributario_pr019.html";
const URL_ET_PR035 =
  "http://www.secretariasenado.gov.co/senado/basedoc/estatuto_tributario_pr035.html";
const URL_UGPP_APORTES = "https://www.ugpp.gov.co/aportes";
const URL_CST_PR007 =
  "http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr007.html";
const URL_LEY_0050_1990 =
  "https://normograma.sena.edu.co/compilacion/docs/ley_0050_1990_pr002.htm";
const URL_LEY_0021_1982 =
  "https://normograma.sena.edu.co/compilacion/docs/ley_0021_1982.htm";
const URL_LEY_0089_1988 =
  "https://normograma.sena.edu.co/compilacion/docs/ley_0089_1988.htm";
const URL_UVT_2026_RESOLUCION =
  "https://www.dian.gov.co/normatividad/Normatividad/Resoluci%C3%B3n%20000238%20de%2015-12-2025.Pdf";
const URL_DIAN_UVT =
  "https://www.dian.gov.co/normatividad/Paginas/UVT.aspx";

export const legalParameters: SeedLegalParameter[] = [
  /* ------------------------------------------------------------------ */
  /* Salarial                                                            */
  /* ------------------------------------------------------------------ */
  {
    key: "smmlv",
    label: "Salario mínimo mensual legal vigente (SMMLV)",
    unit: "COP",
    category: "salarial",
    description:
      "Salario mínimo legal mensual vigente fijado por decreto para cada año.",
    sortOrder: 10,
    versions: [
      {
        value: 1300000,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: "2025-01-01",
        sourceName: "Ministerio del Trabajo — Decreto 2292 de 2023",
        sourceUrl: URL_DECRETO_2292_2023,
        normativeRef: "Decreto 2292 de 2023, artículo 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Fijado el 29-dic-2023. Vigente desde el 01-ene-2024; derogó el Decreto 2613 de 2022.",
      },
      {
        value: 1423500,
        status: "VERIFIED",
        validFrom: "2025-01-01",
        validTo: "2026-01-01",
        sourceName: "Ministerio del Trabajo — Decreto 1572 de 2024",
        sourceUrl: URL_DECRETO_1572_2024,
        normativeRef: "Decreto 1572 de 2024, artículo 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Fijado el 24-dic-2024. Vigente desde el 01-ene-2025; derogado por el Decreto 1469 de 2025.",
      },
      {
        value: 1750905,
        status: "VERIFIED",
        validFrom: "2026-01-01",
        validTo: null,
        sourceName:
          "Ministerio del Trabajo — Decreto 1469 de 2025 (ratificado por el Decreto 0159 de 2026)",
        sourceUrl: URL_DECRETO_1469_2025,
        normativeRef:
          "Decreto 1469 de 2025, artículo 1; Decreto 0159 de 2026, artículo 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "El Decreto 1469 de 2025 (29-dic-2025) fijó $1.750.905 desde el 01-ene-2026, con incremento del 23% (+$327.405). Tras la suspensión provisional decretada por el Consejo de Estado, el Decreto 0159 de 2026 (19-feb-2026) volvió a fijar transitoriamente el mismo valor. Ambas fuentes fueron consultadas: " +
          URL_DECRETO_0159_2026 +
          ".",
      },
    ],
  },
  {
    key: "auxilio-transporte",
    label: "Auxilio de transporte",
    unit: "COP",
    category: "salarial",
    description:
      "Auxilio mensual de transporte para trabajadores que devengan hasta 2 SMMLV.",
    sortOrder: 20,
    versions: [
      {
        value: 162000,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: "2025-01-01",
        sourceName: "Ministerio de Transporte — Decreto 2293 de 2023",
        sourceUrl: URL_DECRETO_2293_2023,
        normativeRef: "Decreto 2293 de 2023, artículo 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Fijado el 29-dic-2023. Aplica a quienes devengan hasta 2 SMMLV; derogó el Decreto 2614 de 2022.",
      },
      {
        value: 200000,
        status: "VERIFIED",
        validFrom: "2025-01-01",
        validTo: "2026-01-01",
        sourceName: "Ministerio de Transporte — Decreto 1573 de 2024",
        sourceUrl: URL_DECRETO_1573_2024,
        normativeRef: "Decreto 1573 de 2024, artículo 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Fijado el 24-dic-2024. Derogado por el artículo 2 del Decreto 1470 de 2025.",
      },
      {
        value: 249095,
        status: "VERIFIED",
        validFrom: "2026-01-01",
        validTo: null,
        sourceName: "Ministerio de Transporte — Decreto 1470 de 2025",
        sourceUrl: URL_DECRETO_1470_2025,
        normativeRef: "Decreto 1470 de 2025, artículo 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Fijado el 29-dic-2025 en $249.095 (no en $249.000 como difundieron algunos medios). Deroga el Decreto 1573 de 2024.",
      },
    ],
  },
  {
    key: "auxilio-transporte-umbral-smmlv",
    label: "Umbral de SMMLV para el auxilio de transporte",
    unit: "NUMBER",
    category: "salarial",
    description:
      "Número de salarios mínimos hasta el cual se tiene derecho al auxilio de transporte.",
    sortOrder: 30,
    versions: [
      {
        value: 2,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Ministerio de Transporte — Decretos 2293 de 2023, 1573 de 2024 y 1470 de 2025",
        sourceUrl: URL_DECRETO_1470_2025,
        normativeRef:
          "Decreto 1470 de 2025, artículo 1 (mismo umbral en los Decretos 2293 de 2023 y 1573 de 2024)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Los tres decretos consultados fijan el auxilio para quienes devengan «hasta dos (2) veces el Salario Mínimo Legal Mensual Vigente». El umbral no cambió entre 2024 y 2026.",
      },
    ],
  },
  {
    key: "salario-integral-recargo",
    label: "Factor prestacional del salario integral",
    unit: "PERCENT",
    category: "salarial",
    description:
      "Recargo prestacional mínimo que debe incluir el salario integral sobre la remuneración ordinaria.",
    sortOrder: 40,
    versions: [
      {
        value: 30,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR004,
        normativeRef:
          "Código Sustantivo del Trabajo, artículo 132 (texto modificado por el artículo 18 de la Ley 50 de 1990)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "El salario integral no puede ser inferior a 10 SMMLV más un factor prestacional no inferior al 30% de esa cuantía.",
      },
    ],
  },
  {
    key: "prima-dias",
    label: "Días de salario por prima de servicios (semestre)",
    unit: "DAYS",
    category: "salarial",
    description:
      "Días de salario que corresponden por prima de servicios en cada semestre.",
    sortOrder: 50,
    versions: [
      {
        value: 30,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR010,
        normativeRef:
          "Código Sustantivo del Trabajo, artículo 306 (modificado por el artículo 1 de la Ley 1788 de 2016)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "La prima es de 30 días de salario por año, pagadera en dos cuotas (máximo 30 de junio y primeros 20 días de diciembre): equivalen a 15 días por semestre.",
      },
    ],
  },
  {
    key: "cesantias-dias",
    label: "Días de salario por cesantías (año)",
    unit: "DAYS",
    category: "salarial",
    description:
      "Días de salario que corresponden por auxilio de cesantías por cada año de servicios.",
    sortOrder: 60,
    versions: [
      {
        value: 30,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR008,
        normativeRef: "Código Sustantivo del Trabajo, artículo 249",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "«Un mes de salario por cada año de servicios y proporcionalmente por fracción de año» = 30 días.",
      },
    ],
  },
  {
    key: "vacaciones-dias",
    label: "Días hábiles de vacaciones por año",
    unit: "DAYS",
    category: "salarial",
    description:
      "Días hábiles consecutivos de vacaciones remuneradas por año de servicios.",
    sortOrder: 70,
    versions: [
      {
        value: 15,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR006,
        normativeRef: "Código Sustantivo del Trabajo, artículo 186, numeral 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Quince (15) días hábiles consecutivos por cada año de servicios.",
      },
    ],
  },
  {
    key: "intereses-cesantias",
    label: "Intereses sobre cesantías (tasa anual)",
    unit: "PERCENT",
    category: "salarial",
    description:
      "Tasa de interés anual que el empleador paga sobre las cesantías del trabajador.",
    sortOrder: 80,
    versions: [
      {
        value: 12,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Ley 50 de 1990",
        sourceUrl: URL_LEY_0050_1990,
        normativeRef: "Ley 50 de 1990, artículo 99, numeral 2",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "«El empleador cancelará al trabajador los intereses legales del 12% anual o proporcionales por fracción» sobre la cesantía liquidada cada 31 de diciembre. Texto corroborado en el normograma oficial del SENA (https://normograma.sena.edu.co), que compila la Ley 50 de 1990.",
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Seguridad social                                                    */
  /* ------------------------------------------------------------------ */
  {
    key: "salud-empleado",
    label: "Aporte a salud a cargo del empleado",
    unit: "PERCENT",
    category: "seguridad-social",
    description: "Porcentaje del ingreso base de cotización a cargo del trabajador.",
    sortOrder: 110,
    versions: [
      {
        value: 4,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Ley 100 de 1993",
        sourceUrl: URL_LEY_100_PR004,
        normativeRef:
          "Ley 100 de 1993, artículo 204 (inciso 1 modificado por el artículo 10 de la Ley 1122 de 2007)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Cotización total a salud 12,5%: 8,5% a cargo del empleador y 4% a cargo del empleado.",
      },
    ],
  },
  {
    key: "salud-empleador",
    label: "Aporte a salud a cargo del empleador",
    unit: "PERCENT",
    category: "seguridad-social",
    description: "Porcentaje del ingreso base de cotización a cargo del empleador.",
    sortOrder: 120,
    versions: [
      {
        value: 8.5,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Ley 100 de 1993",
        sourceUrl: URL_LEY_100_PR004,
        normativeRef:
          "Ley 100 de 1993, artículo 204 (inciso 1 modificado por el artículo 10 de la Ley 1122 de 2007)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "1,5 puntos de la cotización se trasladan a la subcuenta de solidaridad del Fosyga. Corroborado además en la tabla oficial de la UGPP (" +
          URL_UGPP_APORTES +
          ").",
      },
    ],
  },
  {
    key: "pension-empleado",
    label: "Aporte a pensión a cargo del empleado",
    unit: "PERCENT",
    category: "seguridad-social",
    description: "Porcentaje del ingreso base de cotización a cargo del trabajador.",
    sortOrder: 130,
    versions: [
      {
        value: 4,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "UGPP — Unidad de Gestión Pensional y Parafiscales",
        sourceUrl: URL_UGPP_APORTES,
        normativeRef:
          "Sistema General de Pensiones: cotización total 16% (12% empleador + 4% trabajador); Ley 100 de 1993, artículo 20, y Ley 797 de 2003, artículo 7",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "La tabla oficial de la UGPP fija pensión en 12% empleador / 4% trabajador (16% total) para 2025. La Ley 2381 de 2024 (artículo 20: 16% con 75% empleador y 25% trabajador) tiene su entrada en vigencia suspendida según la compilación consultada (" +
          URL_LEY_2466_2025 +
          "), por lo que no se aplica.",
      },
    ],
  },
  {
    key: "pension-empleador",
    label: "Aporte a pensión a cargo del empleador",
    unit: "PERCENT",
    category: "seguridad-social",
    description: "Porcentaje del ingreso base de cotización a cargo del empleador.",
    sortOrder: 140,
    versions: [
      {
        value: 12,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "UGPP — Unidad de Gestión Pensional y Parafiscales",
        sourceUrl: URL_UGPP_APORTES,
        normativeRef:
          "Sistema General de Pensiones: cotización total 16% (12% empleador + 4% trabajador); Ley 100 de 1993, artículo 20, y Ley 797 de 2003, artículo 7",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Confirmado en la tabla oficial de la UGPP para 2025. Ver la nota de pension-empleado sobre la suspensión de la Ley 2381 de 2024.",
      },
    ],
  },
  {
    key: "fsp-empleado",
    label: "Aporte adicional al Fondo de Solidaridad Pensional",
    unit: "PERCENT",
    category: "seguridad-social",
    description:
      "Aporte adicional a cargo del trabajador con ingreso igual o superior a 4 SMMLV.",
    sortOrder: 150,
    versions: [
      {
        value: 1,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Ley 797 de 2003",
        sourceUrl: URL_LEY_797_2003,
        normativeRef: "Ley 797 de 2003, artículo 8",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Aporte adicional del 1% para ingresos iguales o superiores a 4 SMMLV (y del 2% desde 16 SMMLV). La Ley 2381 de 2024 planteó tramos de 1,5% / 1,8% / 2,5% / 2,8% / 3%, pero su vigencia está suspendida.",
      },
    ],
  },
  {
    key: "arl-clase-1",
    label: "Aporte ARL clase de riesgo I",
    unit: "PERCENT",
    category: "seguridad-social",
    description:
      "Cotización al Sistema General de Riesgos Laborales para la clase de riesgo I (valor inicial).",
    sortOrder: 160,
    versions: [
      {
        value: 0.522,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Presidencia de la República — Decreto 1772 de 1994",
        sourceUrl: URL_DECRETO_1772_1994,
        normativeRef: "Decreto 1772 de 1994, artículo 13 (tabla de cotizaciones)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Valor inicial de la clase I: 0,522% (rango 0,348%–0,696%). Las empresas nuevas cotizan por el valor inicial.",
      },
    ],
  },
  {
    key: "arl-clase-2",
    label: "Aporte ARL clase de riesgo II",
    unit: "PERCENT",
    category: "seguridad-social",
    description:
      "Cotización al Sistema General de Riesgos Laborales para la clase de riesgo II (valor inicial).",
    sortOrder: 170,
    versions: [
      {
        value: 1.044,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Presidencia de la República — Decreto 1772 de 1994",
        sourceUrl: URL_DECRETO_1772_1994,
        normativeRef: "Decreto 1772 de 1994, artículo 13 (tabla de cotizaciones)",
        verifiedAt: VERIFIED_AT,
        changeNote: "Valor inicial de la clase II: 1,044% (rango 0,435%–1,653%).",
      },
    ],
  },
  {
    key: "arl-clase-3",
    label: "Aporte ARL clase de riesgo III",
    unit: "PERCENT",
    category: "seguridad-social",
    description:
      "Cotización al Sistema General de Riesgos Laborales para la clase de riesgo III (valor inicial).",
    sortOrder: 180,
    versions: [
      {
        value: 2.436,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Presidencia de la República — Decreto 1772 de 1994",
        sourceUrl: URL_DECRETO_1772_1994,
        normativeRef: "Decreto 1772 de 1994, artículo 13 (tabla de cotizaciones)",
        verifiedAt: VERIFIED_AT,
        changeNote: "Valor inicial de la clase III: 2,436% (rango 0,783%–4,089%).",
      },
    ],
  },
  {
    key: "arl-clase-4",
    label: "Aporte ARL clase de riesgo IV",
    unit: "PERCENT",
    category: "seguridad-social",
    description:
      "Cotización al Sistema General de Riesgos Laborales para la clase de riesgo IV (valor inicial).",
    sortOrder: 190,
    versions: [
      {
        value: 4.35,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Presidencia de la República — Decreto 1772 de 1994",
        sourceUrl: URL_DECRETO_1772_1994,
        normativeRef: "Decreto 1772 de 1994, artículo 13 (tabla de cotizaciones)",
        verifiedAt: VERIFIED_AT,
        changeNote: "Valor inicial de la clase IV: 4,350% (rango 1,740%–6,060%).",
      },
    ],
  },
  {
    key: "arl-clase-5",
    label: "Aporte ARL clase de riesgo V",
    unit: "PERCENT",
    category: "seguridad-social",
    description:
      "Cotización al Sistema General de Riesgos Laborales para la clase de riesgo V (valor inicial).",
    sortOrder: 200,
    versions: [
      {
        value: 6.96,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Presidencia de la República — Decreto 1772 de 1994",
        sourceUrl: URL_DECRETO_1772_1994,
        normativeRef: "Decreto 1772 de 1994, artículo 13 (tabla de cotizaciones)",
        verifiedAt: VERIFIED_AT,
        changeNote: "Valor inicial de la clase V: 6,960% (rango 3,219%–8,700%).",
      },
    ],
  },
  {
    key: "caja-compensacion",
    label: "Aporte a caja de compensación familiar",
    unit: "PERCENT",
    category: "seguridad-social",
    description: "Aporte parafiscal a cargo del empleador para cajas de compensación familiar.",
    sortOrder: 210,
    versions: [
      {
        value: 4,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "UGPP — Unidad de Gestión Pensional y Parafiscales",
        sourceUrl: URL_UGPP_APORTES,
        normativeRef:
          "Tabla oficial de aportes: caja de compensación 4% a cargo del empleador",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Confirmado en la tabla oficial de la UGPP (2025). Aplica sobre la nómina de los trabajadores.",
      },
    ],
  },
  {
    key: "sena",
    label: "Aporte parafiscal al SENA",
    unit: "PERCENT",
    category: "seguridad-social",
    description: "Aporte parafiscal a cargo del empleador para el SENA.",
    sortOrder: 220,
    versions: [
      {
        value: 2,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Ley 21 de 1982",
        sourceUrl: URL_LEY_0021_1982,
        normativeRef: "Ley 21 de 1982, artículo 12, numeral 2",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "«El dos por ciento (2%) para el Servicio Nacional de Aprendizaje (SENA)» sobre los aportes de los empleadores del sector privado y de las entidades públicas. Texto corroborado en el normograma oficial del SENA.",
      },
    ],
  },
  {
    key: "icbf",
    label: "Aporte parafiscal al ICBF",
    unit: "PERCENT",
    category: "seguridad-social",
    description: "Aporte parafiscal a cargo del empleador para el ICBF.",
    sortOrder: 230,
    versions: [
      {
        value: 3,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Ley 89 de 1988",
        sourceUrl: URL_LEY_0089_1988,
        normativeRef: "Ley 89 de 1988, artículo 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "«A partir del 1o de enero de 1989 los aportes para el Instituto Colombiano de Bienestar Familiar -ICBF- ordenados por las Leyes 27 de 1974 y 7a de 1979, se aumentan al tres por ciento (3%) del valor de la nómina mensual de salarios.» El 3% rige desde 1989, por lo que cubre 2024-2026.",
      },
    ],
  },
  {
    key: "incapacidad-porcentaje-1-90",
    label: "Porcentaje de pago de incapacidad (días 1 a 90)",
    unit: "PERCENT",
    category: "seguridad-social",
    description:
      "Porcentaje del salario que se reconoce por incapacidad temporal por enfermedad general en los primeros 90 días.",
    sortOrder: 240,
    versions: [
      {
        value: 66.67,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR007,
        normativeRef: "Código Sustantivo del Trabajo, artículo 227",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "CST art. 227: por enfermedad no profesional el auxilio monetario es de «las dos terceras (2/3) partes del salario durante los primeros noventa (90) días» = 66,67% (se registra el valor redondeado a dos decimales). Aplica a enfermedad general; los accidentes de trabajo y enfermedades laborales tienen otro régimen (a cargo de la ARL) cuyo porcentaje no se corroboró en esta ronda.",
      },
    ],
  },
  {
    key: "incapacidad-porcentaje-91-180",
    label: "Porcentaje de pago de incapacidad (días 91 a 180)",
    unit: "PERCENT",
    category: "seguridad-social",
    description:
      "Porcentaje del salario que se reconoce por incapacidad temporal por enfermedad general entre los días 91 y 180.",
    sortOrder: 250,
    versions: [
      {
        value: 50,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR007,
        normativeRef: "Código Sustantivo del Trabajo, artículo 227",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "CST art. 227: «la mitad del salario por el tiempo restante» (días 91 a 180) = 50%, para enfermedad no profesional. Ver la nota de incapacidad-porcentaje-1-90 sobre el régimen distinto de riesgos laborales.",
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Jornada y recargos                                                  */
  /* ------------------------------------------------------------------ */
  {
    key: "jornada-semanal-horas",
    label: "Jornada máxima semanal (horas)",
    unit: "HOURS",
    category: "jornada",
    description:
      "Duración máxima de la jornada ordinaria semanal con la reducción gradual de la Ley 2101 de 2021.",
    sortOrder: 310,
    versions: [
      {
        value: 47,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: "2024-07-15",
        sourceName: "Congreso de la República — Ley 2101 de 2021",
        sourceUrl: URL_LEY_2101_2021,
        normativeRef: "Ley 2101 de 2021, artículos 2 y 3",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "47 horas semanales: primera reducción, transcurridos dos años desde la vigencia de la ley (15-jul-2021 → 15-jul-2023).",
      },
      {
        value: 46,
        status: "VERIFIED",
        validFrom: "2024-07-15",
        validTo: "2025-07-15",
        sourceName: "Congreso de la República — Ley 2101 de 2021",
        sourceUrl: URL_LEY_2101_2021,
        normativeRef: "Ley 2101 de 2021, artículos 2 y 3",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "46 horas semanales: segunda reducción, pasados tres años de la vigencia (15-jul-2024).",
      },
      {
        value: 44,
        status: "VERIFIED",
        validFrom: "2025-07-15",
        validTo: "2026-07-15",
        sourceName: "Congreso de la República — Ley 2101 de 2021",
        sourceUrl: URL_LEY_2101_2021,
        normativeRef: "Ley 2101 de 2021, artículos 2 y 3",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "44 horas semanales: a partir del cuarto año se reducen dos horas cada año (15-jul-2025).",
      },
      {
        value: 42,
        status: "VERIFIED",
        validFrom: "2026-07-15",
        validTo: null,
        sourceName: "Congreso de la República — Ley 2101 de 2021",
        sourceUrl: URL_LEY_2101_2021,
        normativeRef:
          "Ley 2101 de 2021, artículos 2 y 3 (jornada máxima de 42 horas, confirmada por el artículo 11 de la Ley 2466 de 2025)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "42 horas semanales: tope legal de la reducción gradual (15-jul-2026). El artículo 11 de la Ley 2466 de 2025 mantiene el máximo de 42 horas y remite a la aplicación gradual de la Ley 2101.",
      },
    ],
  },
  {
    key: "recargo-nocturno",
    label: "Recargo por trabajo nocturno",
    unit: "PERCENT",
    category: "jornada",
    description: "Recargo sobre el valor del trabajo diurno por laborar en jornada nocturna.",
    sortOrder: 320,
    versions: [
      {
        value: 35,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR005,
        normativeRef:
          "Código Sustantivo del Trabajo, artículo 168, numeral 1 (modificado por el artículo 24 de la Ley 50 de 1990)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "La tarifa del 35% no cambió. Sí cambió la ventana nocturna: el artículo 10 de la Ley 2466 de 2025 modificó el artículo 160 del CST y fijó el trabajo nocturno entre las 19:00 y las 06:00, con vigencia seis meses después de la sanción (25-jun-2025), es decir desde el 25-dic-2025.",
      },
    ],
  },
  {
    key: "recargo-dominical-festivo",
    label: "Recargo por trabajo en día de descanso obligatorio",
    unit: "PERCENT",
    category: "jornada",
    description:
      "Recargo por laborar en domingo, día de descanso obligatorio o festivo, con la implementación gradual de la Ley 2466 de 2025.",
    sortOrder: 330,
    versions: [
      {
        value: null,
        status: "PENDING_REVIEW",
        validFrom: "2024-01-01",
        validTo: "2025-07-01",
        sourceName: null,
        sourceUrl: null,
        normativeRef: null,
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Pendiente: la tasa del 75% vigente hasta el 30-jun-2025 proviene del texto anterior del artículo 179 del CST, que las compilaciones consultadas no publican (solo muestran el texto modificado por la Ley 2466 de 2025). Falta la fuente oficial del texto derogado para registrar el valor.",
      },
      {
        value: 80,
        status: "VERIFIED",
        validFrom: "2025-07-01",
        validTo: "2026-07-01",
        sourceName: "Congreso de la República — Ley 2466 de 2025",
        sourceUrl: URL_LEY_2466_2025,
        normativeRef:
          "Ley 2466 de 2025, artículo 14 (nuevo artículo 179 del CST) y parágrafo transitorio",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "El nuevo artículo 179 fija el recargo en 100%, pero el parágrafo transitorio permite implementarlo gradualmente: 80% desde el 1-jul-2025, 90% desde el 1-jul-2026 y 100% desde el 1-jul-2027. El 80% se modela como la tasa aplicable del periodo.",
      },
      {
        value: 90,
        status: "VERIFIED",
        validFrom: "2026-07-01",
        validTo: "2027-07-01",
        sourceName: "Congreso de la República — Ley 2466 de 2025",
        sourceUrl: URL_LEY_2466_2025,
        normativeRef:
          "Ley 2466 de 2025, artículo 14 (nuevo artículo 179 del CST) y parágrafo transitorio",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "90% desde el 1-jul-2026. Desde el 1-jul-2027 aplica el 100% pleno según el mismo parágrafo transitorio; no se crea versión 2027 en este archivo.",
      },
    ],
  },
  {
    key: "hora-extra-diurna",
    label: "Recargo por hora extra diurna",
    unit: "PERCENT",
    category: "jornada",
    description: "Recargo sobre el trabajo ordinario diurno por trabajo suplementario diurno.",
    sortOrder: 340,
    versions: [
      {
        value: 25,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR005,
        normativeRef:
          "Código Sustantivo del Trabajo, artículo 168, numeral 2 (modificado por el artículo 24 de la Ley 50 de 1990)",
        verifiedAt: VERIFIED_AT,
        changeNote: "Recargo del 25% sobre el valor del trabajo ordinario diurno.",
      },
    ],
  },
  {
    key: "hora-extra-nocturna",
    label: "Recargo por hora extra nocturna",
    unit: "PERCENT",
    category: "jornada",
    description: "Recargo sobre el trabajo ordinario diurno por trabajo suplementario nocturno.",
    sortOrder: 350,
    versions: [
      {
        value: 75,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Código Sustantivo del Trabajo",
        sourceUrl: URL_CST_PR005,
        normativeRef:
          "Código Sustantivo del Trabajo, artículo 168, numeral 3 (modificado por el artículo 24 de la Ley 50 de 1990)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Recargo del 75% sobre el valor del trabajo ordinario diurno. La base horaria nocturna se rige por el artículo 160 del CST.",
      },
    ],
  },
  {
    key: "hora-extra-dominical-diurna",
    label: "Recargo por hora extra dominical diurna",
    unit: "PERCENT",
    category: "jornada",
    description:
      "Recargo por trabajo suplementario diurno en domingo o día de descanso obligatorio.",
    sortOrder: 360,
    versions: [
      {
        value: null,
        status: "PENDING_REVIEW",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: null,
        sourceUrl: null,
        normativeRef: null,
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Pendiente: el CST fija por separado el recargo dominical (artículo 179) y el recargo por trabajo extra (artículo 168), y su numeral 4 declara los recargos excluyentes entre sí. Además, el componente dominical ya no es fijo: la Ley 2466 de 2025 lo llevó a 80% desde jul-2025 y 90% desde jul-2026 (100% desde jul-2027), de modo que una tasa combinada cambiaría por periodo. No se localizó fuente oficial que fije la tasa combinada; no se registra valor.",
      },
    ],
  },
  {
    key: "hora-extra-dominical-nocturna",
    label: "Recargo por hora extra dominical nocturna",
    unit: "PERCENT",
    category: "jornada",
    description:
      "Recargo por trabajo suplementario nocturno en domingo o día de descanso obligatorio.",
    sortOrder: 370,
    versions: [
      {
        value: null,
        status: "PENDING_REVIEW",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: null,
        sourceUrl: null,
        normativeRef: null,
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Pendiente: mismo vacío que en hora-extra-dominical-diurna. Además, desde el 25-dic-2025 la jornada nocturna empieza a las 19:00 (Ley 2466 de 2025, artículo 10), lo que cambia qué horas extra son nocturnas.",
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Tributario                                                          */
  /* ------------------------------------------------------------------ */
  {
    key: "uvt",
    label: "Unidad de Valor Tributario (UVT)",
    unit: "COP",
    category: "tributario",
    description: "Valor de la UVT fijado anualmente por resolución de la DIAN.",
    sortOrder: 410,
    versions: [
      {
        value: null,
        status: "PENDING_REVIEW",
        validFrom: "2024-01-01",
        validTo: "2025-01-01",
        sourceName: null,
        sourceUrl: null,
        normativeRef: null,
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Pendiente: la DIAN ya no publica la ficha histórica de la UVT 2024 (su listado interno de normas UVT llega hasta 2020 y la ficha vigente solo conserva 2025 y 2026). No se localizó la resolución de 2024 ni un documento oficial con la cifra, por lo que no se registra valor.",
      },
      {
        value: 49799,
        status: "VERIFIED",
        validFrom: "2025-01-01",
        validTo: "2026-01-01",
        sourceName: "DIAN — Unidad de Valor Tributario (UVT)",
        sourceUrl: URL_DIAN_UVT,
        normativeRef:
          "Resolución anual de la DIAN que fija la UVT para 2025; valor confirmado por la DIAN en la ficha de la UVT 2026 («COP$49.799»)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "La ficha oficial de la UVT en dian.gov.co informa que la UVT 2026 ($52.374) representa un incremento del 5,17% frente a la UVT vigente en 2025, «COP$49.799». El documento de la resolución de 2025 no se localizó como archivo independiente.",
      },
      {
        value: 52374,
        status: "VERIFIED",
        validFrom: "2026-01-01",
        validTo: null,
        sourceName: "DIAN — Resolución 000238 del 15 de diciembre de 2025",
        sourceUrl: URL_UVT_2026_RESOLUCION,
        normativeRef: "Resolución DIAN 000238 del 15 de diciembre de 2025, artículo 1",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Valor publicado por la DIAN: «De acuerdo con lo previsto en la Resolución 000238 del 15 de diciembre de 2025, el valor de la UVT para el 2026 es de: COP $52.374». Se consultó la ficha oficial de la UVT (https://www.dian.gov.co/normatividad/Paginas/UVT.aspx) y el PDF de la resolución respondió HTTP 200 (application/pdf).",
      },
    ],
  },
  {
    key: "iva-general",
    label: "Tarifa general del IVA",
    unit: "PERCENT",
    category: "tributario",
    description: "Tarifa general del impuesto sobre las ventas.",
    sortOrder: 420,
    versions: [
      {
        value: 19,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Estatuto Tributario",
        sourceUrl: URL_ET_PR019,
        normativeRef:
          "Estatuto Tributario, artículo 468 (modificado por el artículo 184 de la Ley 1819 de 2016)",
        verifiedAt: VERIFIED_AT,
        changeNote:
          "Tarifa general del 19%, salvo las excepciones del título. Un punto del recaudo se destina a salud.",
      },
    ],
  },
  {
    key: "gmf",
    label: "Gravamen a los Movimientos Financieros (4 x 1.000)",
    unit: "PERCENT",
    category: "tributario",
    description: "Tarifa del gravamen a los movimientos financieros.",
    sortOrder: 430,
    versions: [
      {
        value: 0.4,
        status: "VERIFIED",
        validFrom: "2024-01-01",
        validTo: null,
        sourceName: "Congreso de la República — Estatuto Tributario",
        sourceUrl: URL_ET_PR035,
        normativeRef:
          "Estatuto Tributario, artículo 872 (modificado por el artículo 214 de la Ley 1819 de 2016)",
        verifiedAt: VERIFIED_AT,
        changeNote: "Tarifa del cuatro por mil (4 x 1.000) = 0,4%.",
      },
    ],
  },
];
