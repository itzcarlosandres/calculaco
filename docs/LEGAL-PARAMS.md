# Parámetros legales y económicos — Colombia 2024, 2025 y 2026

Fuente de datos: `prisma/seed-data/legal-parameters.data.ts`
Fecha de verificación de todo el archivo: **2026-12-03** (America/Bogota).
Regla aplicada: solo se marca `VERIFIED` lo corroborado en una URL oficial consultada con éxito
(HTTP 200). Lo no corroborado queda `PENDING_REVIEW` con `value: null`.

## Cómo se verificó

1. `web_search` y `web_fetch` no están disponibles en este entorno; toda la consulta se hizo con
   `pwsh` + `Invoke-WebRequest`.
2. El buscador DuckDuckGo (`html.duckduckgo.com`) empezó a devolver HTTP 202 con página antirrobot
   (`anomaly`/`challenge`) tras las primeras consultas, y Bing devolvió resultados genéricos que
   ignoran el operador `site:`. Por eso el trabajo se apoyó en **URLs oficiales predecibles**:
   - Normograma del Ministerio TIC (compilación jurídica con transcripción de decretos y leyes):
     `https://normograma.mintic.gov.co/mintic/compilacion/docs/<tipo>_<número>_<año>.htm`
   - Secretaría del Senado, base de datos jurídica: `http://www.secretariasenado.gov.co/senado/basedoc/`
     (leyes desde 1992, CST por partes `codigo_sustantivo_trabajo_pr00N.html`, Estatuto Tributario
     por partes `estatuto_tributario_pr0NN.html`).
   - UGPP (entidad oficial de gestión pensional y parafiscales): `https://www.ugpp.gov.co/aportes`.
3. Cada valor se leyó en el articulado del documento (se extrajo el texto de los artículos citados),
   no en resúmenes de prensa. Cuando una fuente secundaria sirvió para ubicar un decreto, el dato se
   confirmó después en el texto oficial.
4. Verificación cruzada relevante: la tabla de la UGPP permite recalcular los aportes de 2025 sobre
   el SMMLV de 2025 ($1.423.500): salud trabajador $56.940 = 4%; pensión empleador $170.820 = 12%;
   ARL clase I $7.430 = 0,522%. Los tres coinciden con los porcentajes registrados.
5. Las leyes anteriores a 1992 no están en la base de datos del Senado («leyes desde 1992»). Para
   ellas se usó el **normograma oficial del SENA** (`https://normograma.sena.edu.co/compilacion/docs/`),
   que sí compila la Ley 21 de 1982, la Ley 50 de 1990 (por partes `ley_0050_1990_pr00N.htm`) y la
   Ley 89 de 1988. Ahí se leyeron la tarifa parafiscal del SENA, los intereses de cesantías y el
   porcentaje del ICBF.
6. Para la UVT, el portal de la DIAN sirve la página por JavaScript, así que se consultó su fuente de
   datos institucional (lista `IndicadoresEconomicos` de `www.dian.gov.co`, vía `_api/web/lists`),
   que publica el texto: «De acuerdo con lo previsto en la Resolución 000238 del 15 de diciembre de
   2025, el valor de la UVT para el 2026 es de: COP $52.374» y el dato comparativo de 2025
   («COP$49.799»). El PDF oficial de la Resolución 000238
   (`/normatividad/Normatividad/Resolución 000238 de 15-12-2025.Pdf`) respondió HTTP 200 y
   `application/pdf`.

## Salarial

| clave | vigencia | valor | unidad | referencia normativa | URL consultada | verificado | estado |
|---|---|---|---|---|---|---|---|
| `smmlv` | 2024-01-01 → 2025-01-01 | 1.300.000 | COP | Decreto 2292 de 2023, art. 1 | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_2292_2023.htm | 2026-12-03 | VERIFIED |
| `smmlv` | 2025-01-01 → 2026-01-01 | 1.423.500 | COP | Decreto 1572 de 2024, art. 1 | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1572_2024.htm | 2026-12-03 | VERIFIED |
| `smmlv` | 2026-01-01 → vigente | 1.750.905 | COP | Decreto 1469 de 2025, art. 1; Decreto 0159 de 2026, art. 1 | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1469_2025.htm ; https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_0159_2026.htm | 2026-12-03 | VERIFIED |
| `auxilio-transporte` | 2024-01-01 → 2025-01-01 | 162.000 | COP | Decreto 2293 de 2023, art. 1 | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_2293_2023.htm | 2026-12-03 | VERIFIED |
| `auxilio-transporte` | 2025-01-01 → 2026-01-01 | 200.000 | COP | Decreto 1573 de 2024, art. 1 | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1573_2024.htm | 2026-12-03 | VERIFIED |
| `auxilio-transporte` | 2026-01-01 → vigente | 249.095 | COP | Decreto 1470 de 2025, art. 1 | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1470_2025.htm | 2026-12-03 | VERIFIED |
| `auxilio-transporte-umbral-smmlv` | 2024-01-01 → vigente | 2 | NUMBER | Decretos 2293/2023, 1573/2024 y 1470/2025, art. 1 («hasta dos (2) veces el SMMLV») | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1470_2025.htm | 2026-12-03 | VERIFIED |
| `salario-integral-recargo` | 2024-01-01 → vigente | 30 | PERCENT | CST art. 132 (mod. Ley 50 de 1990, art. 18): factor prestacional no inferior a 30% | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr004.html | 2026-12-03 | VERIFIED |
| `prima-dias` | 2024-01-01 → vigente | 30 | DAYS | CST art. 306 (mod. Ley 1788 de 2016, art. 1): 30 días/año, dos pagos | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr010.html | 2026-12-03 | VERIFIED |
| `cesantias-dias` | 2024-01-01 → vigente | 30 | DAYS | CST art. 249: un mes de salario por año | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr008.html | 2026-12-03 | VERIFIED |
| `vacaciones-dias` | 2024-01-01 → vigente | 15 | DAYS | CST art. 186 num. 1: 15 días hábiles por año | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr006.html | 2026-12-03 | VERIFIED |
| `intereses-cesantias` | 2024-01-01 → vigente | 12 | PERCENT | Ley 50 de 1990, art. 99 num. 2: «intereses legales del 12% anual o proporcionales por fracción» | https://normograma.sena.edu.co/compilacion/docs/ley_0050_1990_pr002.htm | 2026-12-03 | VERIFIED |

## Seguridad social

| clave | vigencia | valor | unidad | referencia normativa | URL consultada | verificado | estado |
|---|---|---|---|---|---|---|---|
| `salud-empleado` | 2024-01-01 → vigente | 4 | PERCENT | Ley 100 de 1993, art. 204 (inciso 1 mod. Ley 1122 de 2007, art. 10) | http://www.secretariasenado.gov.co/senado/basedoc/ley_0100_1993_pr004.html | 2026-12-03 | VERIFIED |
| `salud-empleador` | 2024-01-01 → vigente | 8.5 | PERCENT | Ley 100 de 1993, art. 204 (mod. Ley 1122 de 2007, art. 10) | http://www.secretariasenado.gov.co/senado/basedoc/ley_0100_1993_pr004.html ; https://www.ugpp.gov.co/aportes | 2026-12-03 | VERIFIED |
| `pension-empleado` | 2024-01-01 → vigente | 4 | PERCENT | Sistema General de Pensiones 16% total (12% empleador + 4% trabajador); Ley 100/1993 art. 20 y Ley 797/2003 art. 7 | https://www.ugpp.gov.co/aportes | 2026-12-03 | VERIFIED |
| `pension-empleador` | 2024-01-01 → vigente | 12 | PERCENT | Sistema General de Pensiones 16% total (12% empleador + 4% trabajador); Ley 100/1993 art. 20 y Ley 797/2003 art. 7 | https://www.ugpp.gov.co/aportes | 2026-12-03 | VERIFIED |
| `fsp-empleado` | 2024-01-01 → vigente | 1 | PERCENT | Ley 797 de 2003, art. 8: +1% desde 4 SMMLV (+2% desde 16 SMMLV) | http://www.secretariasenado.gov.co/senado/basedoc/ley_0797_2003.html | 2026-12-03 | VERIFIED |
| `arl-clase-1` | 2024-01-01 → vigente | 0.522 | PERCENT | Decreto 1772 de 1994, art. 13 (tabla; valor inicial; rango 0,348–0,696) | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1772_1994.htm | 2026-12-03 | VERIFIED |
| `arl-clase-2` | 2024-01-01 → vigente | 1.044 | PERCENT | Decreto 1772 de 1994, art. 13 (valor inicial; rango 0,435–1,653) | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1772_1994.htm | 2026-12-03 | VERIFIED |
| `arl-clase-3` | 2024-01-01 → vigente | 2.436 | PERCENT | Decreto 1772 de 1994, art. 13 (valor inicial; rango 0,783–4,089) | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1772_1994.htm | 2026-12-03 | VERIFIED |
| `arl-clase-4` | 2024-01-01 → vigente | 4.35 | PERCENT | Decreto 1772 de 1994, art. 13 (valor inicial; rango 1,740–6,060) | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1772_1994.htm | 2026-12-03 | VERIFIED |
| `arl-clase-5` | 2024-01-01 → vigente | 6.96 | PERCENT | Decreto 1772 de 1994, art. 13 (valor inicial; rango 3,219–8,700) | https://normograma.mintic.gov.co/mintic/compilacion/docs/decreto_1772_1994.htm | 2026-12-03 | VERIFIED |
| `caja-compensacion` | 2024-01-01 → vigente | 4 | PERCENT | Tabla oficial de aportes UGPP (caja de compensación 4%, empleador) | https://www.ugpp.gov.co/aportes | 2026-12-03 | VERIFIED |
| `sena` | 2024-01-01 → vigente | 2 | PERCENT | Ley 21 de 1982, art. 12 num. 2: «dos por ciento (2%) para el SENA» | https://normograma.sena.edu.co/compilacion/docs/ley_0021_1982.htm | 2026-12-03 | VERIFIED |
| `icbf` | 2024-01-01 → vigente | 3 | PERCENT | Ley 89 de 1988, art. 1: aportes al ICBF se aumentan al 3% de la nómina | https://normograma.sena.edu.co/compilacion/docs/ley_0089_1988.htm | 2026-12-03 | VERIFIED |
| `incapacidad-porcentaje-1-90` | 2024-01-01 → vigente | 66.67 | PERCENT | CST art. 227: «dos terceras (2/3) partes del salario» en los primeros 90 días (enfermedad no profesional) | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr007.html | 2026-12-03 | VERIFIED |
| `incapacidad-porcentaje-91-180` | 2024-01-01 → vigente | 50 | PERCENT | CST art. 227: «la mitad del salario por el tiempo restante» (días 91 a 180) | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr007.html | 2026-12-03 | VERIFIED |

## Jornada y recargos

| clave | vigencia | valor | unidad | referencia normativa | URL consultada | verificado | estado |
|---|---|---|---|---|---|---|---|
| `jornada-semanal-horas` | 2024-01-01 → 2024-07-15 | 47 | HOURS | Ley 2101 de 2021, arts. 2 y 3 (2 años desde 15-jul-2021) | https://normograma.mintic.gov.co/mintic/compilacion/docs/ley_2101_2021.htm | 2026-12-03 | VERIFIED |
| `jornada-semanal-horas` | 2024-07-15 → 2025-07-15 | 46 | HOURS | Ley 2101 de 2021, arts. 2 y 3 (3 años) | https://normograma.mintic.gov.co/mintic/compilacion/docs/ley_2101_2021.htm | 2026-12-03 | VERIFIED |
| `jornada-semanal-horas` | 2025-07-15 → 2026-07-15 | 44 | HOURS | Ley 2101 de 2021, arts. 2 y 3 (4.º año, −2 h/año) | https://normograma.mintic.gov.co/mintic/compilacion/docs/ley_2101_2021.htm | 2026-12-03 | VERIFIED |
| `jornada-semanal-horas` | 2026-07-15 → vigente | 42 | HOURS | Ley 2101 de 2021, arts. 2 y 3; Ley 2466 de 2025, art. 11 | https://normograma.mintic.gov.co/mintic/compilacion/docs/ley_2101_2021.htm ; http://www.secretariasenado.gov.co/senado/basedoc/ley_2466_2025.html | 2026-12-03 | VERIFIED |
| `recargo-nocturno` | 2024-01-01 → vigente | 35 | PERCENT | CST art. 168 num. 1 (mod. Ley 50/1990 art. 24); ventana nocturna: Ley 2466 de 2025 art. 10 (19:00–06:00) | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr005.html ; http://www.secretariasenado.gov.co/senado/basedoc/ley_2466_2025.html | 2026-12-03 | VERIFIED |
| `recargo-dominical-festivo` | 2024-01-01 → 2025-07-01 | — | PERCENT | — | — | 2026-12-03 | PENDING_REVIEW |
| `recargo-dominical-festivo` | 2025-07-01 → 2026-07-01 | 80 | PERCENT | Ley 2466 de 2025, art. 14 (nuevo art. 179 CST) y parágrafo transitorio | http://www.secretariasenado.gov.co/senado/basedoc/ley_2466_2025.html | 2026-12-03 | VERIFIED |
| `recargo-dominical-festivo` | 2026-07-01 → 2027-07-01 | 90 | PERCENT | Ley 2466 de 2025, art. 14 y parágrafo transitorio | http://www.secretariasenado.gov.co/senado/basedoc/ley_2466_2025.html | 2026-12-03 | VERIFIED |
| `hora-extra-diurna` | 2024-01-01 → vigente | 25 | PERCENT | CST art. 168 num. 2 (mod. Ley 50/1990 art. 24) | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr005.html | 2026-12-03 | VERIFIED |
| `hora-extra-nocturna` | 2024-01-01 → vigente | 75 | PERCENT | CST art. 168 num. 3 (mod. Ley 50/1990 art. 24) | http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr005.html | 2026-12-03 | VERIFIED |
| `hora-extra-dominical-diurna` | 2024-01-01 → vigente | — | PERCENT | — | — | 2026-12-03 | PENDING_REVIEW |
| `hora-extra-dominical-nocturna` | 2024-01-01 → vigente | — | PERCENT | — | — | 2026-12-03 | PENDING_REVIEW |

## Tributario

| clave | vigencia | valor | unidad | referencia normativa | URL consultada | verificado | estado |
|---|---|---|---|---|---|---|---|
| `uvt` | 2024-01-01 → 2025-01-01 | — | COP | — | — | 2026-12-03 | PENDING_REVIEW |
| `uvt` | 2025-01-01 → 2026-01-01 | 49.799 | COP | Resolución anual DIAN de la UVT 2025 (valor confirmado en la ficha UVT 2026) | https://www.dian.gov.co/normatividad/Paginas/UVT.aspx | 2026-12-03 | VERIFIED |
| `uvt` | 2026-01-01 → vigente | 52.374 | COP | Resolución DIAN 000238 del 15 de diciembre de 2025 | https://www.dian.gov.co/normatividad/Normatividad/Resoluci%C3%B3n%20000238%20de%2015-12-2025.Pdf | 2026-12-03 | VERIFIED |
| `iva-general` | 2024-01-01 → vigente | 19 | PERCENT | Estatuto Tributario art. 468 (mod. Ley 1819 de 2016, art. 184) | http://www.secretariasenado.gov.co/senado/basedoc/estatuto_tributario_pr019.html | 2026-12-03 | VERIFIED |
| `gmf` | 2024-01-01 → vigente | 0.4 | PERCENT | Estatuto Tributario art. 872 (mod. Ley 1819 de 2016, art. 214) | http://www.secretariasenado.gov.co/senado/basedoc/estatuto_tributario_pr035.html | 2026-12-03 | VERIFIED |

## Conflictos y hallazgos entre fuentes

1. **SMMLV 2026: decreto original vs. decreto transitorio.** El Decreto 1469 de 2025 (29-dic-2025)
   fijó $1.750.905 desde el 01-ene-2026. Su aplicación fue suspendida provisionalmente por el Consejo
   de Estado (Sección Segunda, auto del 12-feb-2026, radicado 11001-03-25-000-2026-00004-00), y el
   Decreto 0159 de 2026 (19-feb-2026, Diario Oficial 53.403) volvió a fijar el mismo valor con
   carácter transitorio. El valor coincide; la vigencia jurídica definitiva depende de la sentencia.
   Se modela una sola versión 2026 con nota, porque la cifra no cambia.
2. **Auxilio de transporte 2026: $249.095 vs. $249.000.** El texto oficial del Decreto 1470 de 2025
   dice «doscientos cuarenta y nueve mil noventa y cinco pesos ($249.095)». Varios medios y sitios
   secundarios publicaron $249.000 (redondeo). Se registra el valor oficial.
3. **Recargo dominical/festivo: la Ley 2466 de 2025 cambió el régimen.** El nuevo art. 179 del CST
   fija 100%, con implementación gradual (80% desde 1-jul-2025, 90% desde 1-jul-2026, 100% desde
   1-jul-2027). Cualquier calculadora que aplique 75% en 2026 está desactualizada; el 75% solo
   rigió hasta el 30-jun-2025 y su texto anterior no está publicado en las compilaciones
   consultadas (por eso esa versión queda pendiente).
4. **Jornada nocturna: cambió la ventana, no la tarifa.** La Ley 2466 de 2025 (art. 10) modificó el
   art. 160 del CST: trabajo nocturno de 19:00 a 06:00, vigente seis meses después de la sanción
   (25-jun-2025 → 25-dic-2025). El recargo sigue en 35%. Los motores deben usar la ventana nueva
   para decidir cuándo aplica el recargo.
5. **Jornada semanal: la Ley 2101 no fija fechas literales.** Su art. 3 cuenta años desde la
   vigencia (15-jul-2021) y además dice que la reducción «podrá ser implementada de manera gradual
   por el empleador». Las versiones registradas (47/46/44/42 h) son el tope legal en cada periodo,
   no una obligación automática distinta por empresa. La Ley 2466 de 2025 mantiene el máximo de
   42 horas y remite a la gradualidad de la Ley 2101.
6. **Pensión: 16% vigente vs. reforma suspendida.** La tabla oficial de la UGPP publica 12%
   empleador + 4% trabajador (16%). La Ley 2381 de 2024 (art. 20: 16% con 75% empleador / 25%
   trabajador y nuevos tramos del FSP de 1,5%/1,8%/2,5%/2,8%/3%) tiene la entrada en vigencia
   **suspendida** según la compilación de la Secretaría del Senado consultada, salvo sus arts. 12,
   parágrafo transitorio y 76. Por eso se registra el 12%/4% y el FSP del 1% (Ley 797 de 2003).
   Si la suspensión se levanta, hay que crear nuevas versiones.
7. **Ley 100 art. 20 y el 16%.** El texto compilado de la Ley 100 (modificado por la Ley 797 de
   2003) describe una tasa base del 13,5% con incrementos graduales (1% en 2004, 0,5% en 2005, 0,5%
   en 2006) y un punto potestativo desde 2008. No se localizó el acto que documente la tasa del 16%
   en esa compilación; el 12%/4% se corrobora con la tabla oficial de la UGPP y se cita así.
8. **ARL: se usa el «valor inicial» de la tabla.** El Decreto 1772 de 1994 fija mínimos, iniciales y
   máximos por clase. Las empresas nuevas cotizan por el valor inicial; una empresa con
   siniestralidad puede estar en otro punto del rango. El motor debe permitir ajustar dentro del
   rango, no asumir el inicial como único valor posible.
9. **El ICBF no está en la Ley 21 de 1982.** El art. 12 de la Ley 21 de 1982 solo destina 4% a
   subsidio familiar (cajas) y 2% al SENA. El 3% del ICBF lo fija la **Ley 89 de 1988, art. 1**
   («los aportes... se aumentan al tres por ciento (3%) del valor de la nómina mensual de salarios»),
   que remite a las Leyes 27 de 1974 y 7ª de 1979. Citar solo la Ley 21 de 1982 para el ICBF es
   incorrecto.
10. **Incapacidades: enfermedad general ≠ riesgos laborales.** Los valores 66,67% (días 1-90) y 50%
    (días 91-180) son del **CST art. 227** y corresponden a **enfermedad no profesional**. Para
    accidente de trabajo y enfermedad laboral aplica el régimen de riesgos laborales, con otra
    tarifa; los artículos del Decreto 1295 de 1994 que fijaban el monto (arts. 36 y 37) están
    declarados **inexequibles** en la compilación consultada, y el porcentaje del régimen de AT/EP no
    se corroboró en esta ronda. Los motores deben usar estas claves solo para enfermedad general.
11. **UVT: la DIAN no publica un histórico consultable.** Su ficha actual solo expone 2025 y 2026;
    el listado interno de normas UVT del sitio llega hasta 2020 y no incluye valores. Por eso 2024
    sigue sin dato oficial, aunque fuentes secundarias citen $47.065.

## Pendientes y bloqueos

| clave | qué falta | bloqueo concreto |
|---|---|---|
| `uvt` (2024) | La resolución de la DIAN que fijó la UVT 2024 | La ficha oficial de la UVT en dian.gov.co solo conserva 2025 y 2026; el listado interno de normas UVT del sitio llega hasta 2020 y no publica valores; no se localizó el PDF de la resolución de 2024. Fuentes secundarias citan $47.065, pero no se registra sin documento oficial. |
| `recargo-dominical-festivo` (2024-01-01 → 2025-07-01) | Texto anterior del art. 179 del CST (75%) | Las compilaciones consultadas (Secretaría del Senado, normograma del SENA) publican solo el texto modificado por la Ley 2466 de 2025. La Ley 50 de 1990 no modificó el art. 179 (su art. 26 modificó el art. 173), así que la tasa previa no quedó en las fuentes revisadas. |
| `hora-extra-dominical-diurna` | Tasa combinada de hora extra en domingo/festivo diurno | El CST fija los recargos por separado (arts. 168 y 179) y el art. 168 num. 4 los declara excluyentes; además el componente dominical cambió a 80% (jul-2025) y 90% (jul-2026) con la Ley 2466 de 2025, por lo que la tasa combinada variaría por periodo. No se halló fuente oficial que fije la combinación. |
| `hora-extra-dominical-nocturna` | Tasa combinada de hora extra en domingo/festivo nocturno | Mismo bloqueo; se suma que desde el 25-dic-2025 la jornada nocturna empieza a las 19:00 (Ley 2466 de 2025, art. 10). |

## Notas de implementación para los motores

- Los porcentajes se guardan como número (`4` = 4%), no como fracción.
- `validTo` es **exclusivo**: `2025-01-01` significa que la versión deja de aplicar en esa fecha.
- `jornada-semanal-horas` cambia a mitad de año: hay que comparar por fecha, no por año.
- `recargo-nocturno` mantiene el 35% en todo el periodo, pero la definición de «hora nocturna»
  cambió el 25-dic-2025 (Ley 2466 de 2025, art. 10). Ese dato debería vivir como parámetro de
  ventana horaria (no existe aún como clave en el seed).
- `auxilio-transporte-umbral-smmlv` = 2 se repite en los tres decretos anuales; si se quiere
  versionar por año, el valor es el mismo.
- La clave `incapacidad-porcentaje-91-180` sigue la convención de `AGENTS.md`; no se creó alias.
