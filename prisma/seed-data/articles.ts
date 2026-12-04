/**
 * Artículos editoriales de arranque.
 *
 * Son textos reales y breves escritos para el sitio (no generados por IA ni
 * presentados como noticias). Sirven para validar el CMS, el listado del blog y
 * los enlaces internos. Se publican con autor humano y fecha de revisión.
 */

export type SeedArticle = {
  slug: string;
  title: string;
  excerpt: string;
  categorySlug: string;
  contentHtml: string;
  seoTitle: string;
  seoDescription: string;
  relatedCalculatorSlugs: string[];
  tags: string[];
};

export const articles: SeedArticle[] = [
  {
    slug: "como-leer-una-liquidacion-laboral",
    title: "Cómo leer una liquidación laboral en Colombia",
    excerpt:
      "Qué conceptos aparecen al terminar un contrato de trabajo y cómo verificar cada uno antes de firmar.",
    categorySlug: "guias-laborales",
    seoTitle: "Cómo leer una liquidación laboral en Colombia | CalculaCO",
    seoDescription:
      "Guía para entender los conceptos de una liquidación laboral: cesantías, intereses, prima, vacaciones e indemnización.",
    relatedCalculatorSlugs: ["liquidacion-laboral", "prima-de-servicios", "cesantias"],
    tags: ["liquidacion", "prestaciones sociales", "contrato de trabajo"],
    contentHtml: `
<p>Cuando termina un contrato de trabajo en Colombia, el empleador debe entregar
una liquidación con los conceptos causados hasta la fecha de retiro. Entender el
documento evita firmar de conformidad sin haber revisado cada valor.</p>

<h2>Conceptos que suelen aparecer</h2>
<ul>
  <li><strong>Salario pendiente:</strong> días trabajados del último periodo.</li>
  <li><strong>Cesantías:</strong> equivalente a 30 días de salario por año trabajado,
  proporcional al tiempo laborado.</li>
  <li><strong>Intereses sobre cesantías:</strong> 12 % anual sobre el saldo de
  cesantías, con causación proporcional.</li>
  <li><strong>Prima de servicios:</strong> 30 días de salario por semestre,
  proporcional a los días trabajados en el semestre.</li>
  <li><strong>Vacaciones:</strong> 15 días hábiles por año, proporcional; pueden
  compensarse en dinero al terminar el contrato.</li>
  <li><strong>Indemnización:</strong> solo si el retiro no tiene justa causa y
  según el tipo de contrato.</li>
</ul>

<h2>Qué revisar antes de firmar</h2>
<ol>
  <li>Que la fecha de retiro sea la correcta y que los días trabajados coincidan.</li>
  <li>Que el salario base incluya lo que corresponde (salario fijo, auxilio de
  transporte cuando aplique, comisiones devengadas).</li>
  <li>Que las deducciones de salud y pensión correspondan al periodo.</li>
  <li>Que los intereses de cesantías cubran todos los periodos pendientes.</li>
</ol>

<h2>Cómo comprobarlo</h2>
<p>Puedes revisar cada concepto con las herramientas del sitio y comparar el
resultado con el documento. Si el valor difiere, solicita el detalle del cálculo
antes de firmar.</p>

<p><strong>Advertencia:</strong> esta guía es informativa y no sustituye asesoría
laboral. La normativa puede cambiar; verifica el caso concreto con la fuente
oficial o con un profesional.</p>`,
  },
  {
    slug: "que-es-la-uvt-y-para-que-sirve",
    title: "Qué es la UVT y para qué sirve",
    excerpt:
      "La unidad de valor tributario explica muchos topes y tarifas del sistema tributario colombiano.",
    categorySlug: "impuestos",
    seoTitle: "Qué es la UVT y para qué sirve en Colombia | CalculaCO",
    seoDescription:
      "Explicación de la UVT, su actualización anual por la DIAN y su uso en topes, tarifas y sanciones.",
    relatedCalculatorSlugs: ["uvt-a-pesos", "pesos-a-uvt", "retencion-en-la-fuente"],
    tags: ["uvt", "impuestos", "DIAN"],
    contentHtml: `
<p>La Unidad de Valor Tributario (UVT) es una medida de referencia que la DIAN
actualiza cada año. En lugar de fijar cifras en pesos, muchas normas tributarias
expresan topes, tarifas y sanciones en UVT para que se ajusten automáticamente.</p>

<h2>Por qué se usa</h2>
<p>Al expresar un tope en UVT, el valor en pesos se actualiza cada año sin
necesidad de modificar la norma. Para el ciudadano, eso significa que una cifra
que se lee en un artículo puede cambiar de un año a otro.</p>

<h2>Dónde aparece</h2>
<ul>
  <li>Rangos de la tabla de retención en la fuente sobre ingresos laborales.</li>
  <li>Sanciones mínimas y máximas del régimen tributario.</li>
  <li>Topes para ciertas obligaciones y declaraciones.</li>
  <li>Rendimientos y conversiones de valores en UVT a pesos.</li>
</ul>

<h2>Conversión</h2>
<p>Para pasar de UVT a pesos se multiplica la cantidad de UVT por el valor
vigente de la UVT. Para pasar de pesos a UVT se divide. El valor de la UVT de cada
año debe tomarse de la resolución oficial de la DIAN.</p>

<h2>Error frecuente</h2>
<p>Usar la UVT de un año distinto al de la operación. Si calculas una obligación
de 2025 con el valor de 2026, el resultado cambia. Verifica siempre la vigencia.</p>

<p><strong>Advertencia:</strong> este texto es informativo. Para declarar o pagar
impuestos, confirma el valor vigente en la DIAN y consulta a tu contador.</p>`,
  },
];
