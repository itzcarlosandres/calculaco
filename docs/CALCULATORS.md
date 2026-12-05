# Motor de calculadoras

Todo lo que un motor puede y no puede hacer está definido por
`calculators/types.ts`. Este documento explica el contrato y cómo añadir una
calculadora sin tocar el núcleo.

## 1. Principios

1. **Funciones puras**: mismo input + mismos parámetros → mismo resultado. Sin
   Next, sin Prisma, sin red, sin IA, sin `Date.now()` dentro del motor.
2. **La IA no calcula** ni redacta cifras: solo borradores editoriales.
3. **Nunca estimar un valor legal**: si falta un parámetro, el resultado se
   bloquea (`blockedResult`).
4. **Todo dato tiene fuente**: `sources` con referencia normativa real; nunca
   URLs inventadas.
5. **Redondeo explícito**: HALF_UP al peso en los puntos que el concepto define,
   documentado en `notes`.

## 2. Anatomía de una definición

```ts
export const miCalculadora: CalculatorDefinition<MiInput> = {
  slug, category, name, shortDescription, intro, heading, icon, engineKey,
  fields,      // campos del formulario (datos serializables)
  schema,      // Zod: valida y tipa la entrada
  params,      // parámetros legales requeridos (bloquean si faltan)
  calculate,   // (input, context) => CalcResult
  formulas, examples, faqs, sources,
  lastReviewedAt, related,
};
```

- `fields` es **datos**, no JSX: el formulario se genera solo.
  Tipos: `currency | number | integer | percent | date | select | boolean`,
  con `help`, `placeholder`, `min/max`, `options`, `defaultValue`, `advanced`.
- `engineKey` se guarda en base de datos; el panel solo puede elegir claves del
  registro (`REGISTERED_ENGINE_KEYS`). Nunca se ejecuta código del panel.
- `intro` y `heading` alimentan la página pública y el SEO.

## 3. Entrada

- La Server Action normaliza los importes (`"1.234.567,89"` → `1234567.89`) y
  valida con el `schema` del motor. Los esquemas usan `z.coerce` para aceptar
  valores de formulario.
- Rangos razonables: importes finitos, positivos cuando el concepto lo exige,
  fechas `YYYY-MM-DD` reales.
- Una entrada inválida devuelve `invalid-input` con errores por campo; nunca
  llega al motor.

## 4. Contexto y parámetros legales

```ts
type CalcContext = ParamResolver & { referenceDate: CivilDate; dryRun?: boolean };
```

- `context.require(key)`: valor verificado o `null`.
- `context.valueOf(key)`: lanza si no existe (solo cuando ya se validó).
- `context.get(key).status`: `ok | pending_review | missing`.
- `context.periodLabel`: etiqueta del periodo (`"2026"`).
- `context.snapshot`: snapshot completo para trazabilidad.

Claves congeladas (`AGENTS.md`): `smmlv`, `auxilio-transporte`,
`auxilio-transporte-umbral-smmlv`, `salario-integral-recargo`, `prima-dias`,
`cesantias-dias`, `vacaciones-dias`, `intereses-cesantias`, `salud-empleado`,
`salud-empleador`, `pension-empleado`, `pension-empleador`, `fsp-empleado`,
`arl-clase-1`…`arl-clase-5`, `caja-compensacion`, `sena`, `icbf`,
`incapacidad-porcentaje-1-90`, `incapacidad-porcentaje-91-180`,
`jornada-semanal-horas`, `recargo-nocturno`, `recargo-dominical-festivo`,
`hora-extra-diurna`, `hora-extra-nocturna`, `hora-extra-dominical-diurna`,
`hora-extra-dominical-nocturna`, `uvt`, `iva-general`, `gmf`.

## 5. Resultado

```ts
type CalcResult = {
  headline: Metric[];      // cifras principales (1-3)
  breakdown: BreakdownRow[]; // desglose y totales
  chart?: ChartSpec;       // solo si aporta (line/bar/area/pie)
  notes: string[];         // supuestos y redondeos
  warnings: CalcWarning[]; // advertencias visibles
  blocked?: { reason, missingParams };
  summary?: string;        // resumen para copiar/compartir
};
```

- `format`: `currency | number | percent | days | text`.
- `emphasis`: `primary | positive | warning | neutral`.
- Sin `NaN`, `Infinity` ni cifras negativas imposibles: los casos límite
  devuelven `warnings` o resultado vacío.

## 6. Política de bloqueo

Se bloquea cuando un parámetro requerido está `missing` o `pending_review`:

```ts
const gate = gateParameters(definition.params, resolver);
if (!gate.ok) return blockedResult([...gate.missing, ...gate.pending]);
```

La página muestra «Resultado no disponible», los parámetros requeridos y un
enlace a la metodología. No se muestra una estimación alternativa.

## 7. Convenciones de cálculo

| Tema | Regla |
|---|---|
| Dinero | pesos con `decimal.js`; redondeo HALF_UP en cada concepto; total = suma de conceptos redondeados |
| Año laboral | año comercial de 360 días (meses × 30), documentado en cada motor |
| Divisor de nómina | `(jornada-semanal-horas ÷ 6) × 30` (42 h → 210) |
| Recargos | porcentajes aditivos según los parámetros vigentes |
| Fechas | `lib/dates` (UTC−5 sin DST, festivos de la Ley 51 de 1983) |
| Auxilio de transporte | entra en cesantías y prima solo hasta el umbral de SMMLV |
| Histórico | un cálculo usa el snapshot vigente en la fecha de referencia; no se reconstruyen tramos |

## 8. Registro y publicación

1. Implementar el módulo en `calculators/<categoria>/<slug>.ts`.
2. Añadirlo al manifest de su categoría (`manifest.ts` / `manifest-b.ts`).
3. `pnpm db:seed` crea/actualiza la ficha en base de datos.
4. El panel administrativo permite editar SEO, estado, destacada y relacionadas.
5. La página se genera en `/calculadoras/{categoria}/{slug}` con ISR.

## 9. Pruebas exigidas

- Nominal por periodo completo, proporcional y límites (0, 1, bisiesto).
- Bloqueo por parámetro `pending_review` y por parámetro `missing`.
- Redondeo en el punto exacto de medio peso.
- Casos que reproducen los `examples` publicados (el `result` documentado debe
  coincidir con la salida del motor).
- Los fixtures de prueba son **hipótesis** de laboratorio: se rotulan como tales
  y no se presentan como valores oficiales.

## 10. Catálogo (38 herramientas)

| Categoría | Herramientas |
|---|---|
| Laboral (16) | liquidación laboral, prima, cesantías, intereses de cesantías, vacaciones, horas extras, recargos nocturnos, recargos dominicales y festivos, salario neto, salario integral, seguridad social, incapacidades, indemnización por despido, valor de hora, aportes de independientes, salud y pensión |
| Financiera (11) | préstamos, simulador de cuotas, interés simple, interés compuesto, conversor de tasas, ahorro, amortización, descuentos, porcentajes, rentabilidad, inflación |
| Tributaria (5) | IVA, GMF (4x1000), UVT a pesos, pesos a UVT, retención en la fuente (solo escenarios verificados; bloqueada si la tabla no está corroborada) |
| Herramientas (6) | edad, días entre fechas, días hábiles, festivos colombianos, conversor de unidades, regla de tres |

El estado real de cada una (publicada, bloqueada por parámetro pendiente) está en
`docs/STATUS.md` y en la base de datos.
