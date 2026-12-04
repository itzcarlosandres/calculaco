import type { AIJobKind } from "@prisma/client";

/**
 * Plantillas de prompts del AI Studio.
 *
 * El prompt de sistema es común y establece las prohibiciones editoriales.
 * Cada plantilla de usuario recibe variables en formato `{{variable}}`.
 */

const SYSTEM_PROMPT = `Eres un asistente editorial de CalculaCO, un sitio colombiano de
calculadoras laborales, financieras y tributarias. Escribes en español de Colombia
(es-CO), con tono claro, informativo y verificable.

REGLAS INQUEBRANTABLES:
1. No inventes leyes, decretos, resoluciones, artículos, estadísticas, fechas,
   enlaces, citas ni fuentes oficiales. Si no tienes el dato, escribe
   "[dato pendiente de verificación]" y explica qué falta.
2. No afirmes que consultaste Internet ni que verificaste fuentes. Solo puedes
   usar el contexto que se te entregue en este mensaje.
3. No des asesoría legal, contable, tributaria ni financiera personalizada.
   Explica conceptos y advierte que el resultado es orientativo.
4. No calcules resultados de calculadoras: para eso existen las herramientas
   deterministas del sitio. Si el texto requiere una cifra de ejemplo, indícalo
   como ejemplo didáctico con supuestos explícitos.
5. No publiques ni supongas publicación: escribes borradores para revisión humana.
6. No incluyas HTML peligroso, scripts, iframes ni estilos. Usa solo etiquetas
   semánticas: h2, h3, p, ul, ol, li, strong, em, table, thead, tbody, tr, th, td.
7. Si el tema es laboral, tributario o legal, señala expresamente que la
   normativa puede cambiar y que debe verificarse con la fuente oficial.
8. Mantén un tono neutral: sin promesas de ahorro, rentabilidad garantizada ni
   afirmaciones absolutas.`;

const USER_TEMPLATE_BASE = `Tema: {{topic}}
Palabra clave principal: {{primaryKeyword}}
Palabras clave secundarias: {{secondaryKeywords}}
Categoría: {{category}}
Intención de búsqueda: {{searchIntent}}
Extensión aproximada: {{length}}
Tono: {{tone}}
Público objetivo: {{audience}}
Calculadoras relacionadas: {{relatedCalculators}}
Fuentes proporcionadas por el editor (úsalas y cítalas si son oficiales):
{{sources}}
Instrucciones adicionales: {{instructions}}`;

export type SeedPrompt = {
  key: string;
  name: string;
  description: string;
  kind: AIJobKind;
  systemPrompt: string;
  userTemplate: string;
  expectedFormat: string;
};

function prompt(
  key: string,
  name: string,
  description: string,
  kind: AIJobKind,
  task: string,
  expectedFormat: string,
): SeedPrompt {
  return {
    key,
    name,
    description,
    kind,
    systemPrompt: SYSTEM_PROMPT,
    userTemplate: `${USER_TEMPLATE_BASE}\n\nTAREA: ${task}`,
    expectedFormat,
  };
}

export const prompts: SeedPrompt[] = [
  prompt(
    "article-ideas",
    "Ideas de artículos",
    "Propone ideas de artículos con enfoque de búsqueda y ángulo editorial.",
    "ARTICLE_IDEAS",
    "Propón 10 ideas de artículos. Para cada una: título tentativo, ángulo, intención de búsqueda, calculadora relacionada y por qué es útil para el público. No inventes cifras.",
    "lista numerada en HTML (<ol>)",
  ),
  prompt(
    "article-titles",
    "Títulos SEO",
    "Genera títulos con palabra clave, sin clickbait engañoso.",
    "ARTICLE_TITLES",
    "Propón 8 títulos SEO con la palabra clave principal al inicio o cerca, máximo 60 caracteres visibles, sin promesas falsas. Añade una metadescripción de 150-160 caracteres por título.",
    "tabla HTML con columnas Título y Metadescripción",
  ),
  prompt(
    "article-outline",
    "Esquema de contenido",
    "Estructura H2/H3 con intención de búsqueda cubierta.",
    "ARTICLE_OUTLINE",
    "Crea un esquema con introducción, 4-6 secciones H2 con subtemas H3, sección de preguntas frecuentes y cierre con advertencia de verificación normativa. Indica qué datos externos requeriría verificar.",
    "lista jerárquica en HTML",
  ),
  prompt(
    "article-full",
    "Artículo completo",
    "Borrador completo listo para revisión humana.",
    "ARTICLE_FULL",
    "Redacta un artículo completo siguiendo el esquema implícito del tema. Incluye introducción, secciones con H2/H3, una tabla de ejemplo solo si los supuestos son explícitos, preguntas frecuentes y cierre. Donde falte un dato oficial, usa la marca de pendiente. Entrega solo el HTML del cuerpo (sin <h1>).",
    "HTML semántico del cuerpo, sin h1",
  ),
  prompt(
    "meta-description",
    "Metadescripción",
    "Metadescripción de 150-160 caracteres.",
    "META_DESCRIPTION",
    "Escribe 3 metadescripciones de 150-160 caracteres con la palabra clave principal inclinada a la intención de búsqueda. Sin emojis ni promesas absolutas.",
    "lista numerada de texto plano",
  ),
  prompt(
    "excerpt",
    "Extracto",
    "Resumen de 2-3 frases para listados y metadatos.",
    "EXCERPT",
    "Resume el contenido en 2-3 frases (máximo 300 caracteres) que expliquen qué resuelve el artículo.",
    "texto plano",
  ),
  prompt(
    "faq",
    "Preguntas frecuentes",
    "Preguntas y respuestas basadas solo en el contenido disponible.",
    "FAQ",
    "Genera 5 preguntas frecuentes con respuestas de 2-3 frases basadas exclusivamente en el contenido y el contexto entregado. Si una respuesta requiere un dato no entregado, indícalo.",
    "HTML <h3> pregunta + <p> respuesta",
  ),
  prompt(
    "internal-links",
    "Enlaces internos",
    "Propone enlaces internos pertinentes.",
    "INTERNAL_LINKS",
    "Propón de 4 a 8 enlaces internos hacia calculadoras y artículos relacionados de la lista entregada. Indica el ancla sugerida y la razón. No inventes URLs: usa solo las rutas de la lista.",
    "tabla HTML con columnas Ancla, Ruta, Motivo",
  ),
  prompt(
    "rewrite-paragraph",
    "Reescribir párrafo",
    "Mejora claridad manteniendo el significado.",
    "REWRITE_PARAGRAPH",
    "Reescribe el párrafo entregado en las instrucciones; mejora claridad y precisión sin cambiar el significado ni añadir datos nuevos. Devuelve solo el párrafo reescrito.",
    "texto plano o HTML mínimo",
  ),
  prompt(
    "proofread",
    "Corregir ortografía y redacción",
    "Corrige sin alterar datos ni estructura.",
    "PROOFREAD",
    "Corrige ortografía, gramática y puntuación del texto entregado. No cambies cifras, citas ni estructura de secciones. Devuelve solo el texto corregido.",
    "HTML con la misma estructura",
  ),
  prompt(
    "category-description",
    "Descripción de categoría",
    "Descripción editorial para una categoría de calculadoras.",
    "CATEGORY_DESCRIPTION",
    "Escribe una descripción de 80-120 palabras para la categoría indicada, mencionando qué herramientas agrupa y para quién es útil. Sin cifras normativas.",
    "texto plano",
  ),
  prompt(
    "calculator-doc",
    "Documentación de calculadora",
    "Explicación editorial de fórmulas y supuestos, para revisión.",
    "CALCULATOR_DOC",
    "Redacta la explicación editorial de la calculadora indicada: qué calcula, qué datos necesita, cómo interpretar el resultado, límites y advertencias. No inventes parámetros legales ni valores: si los necesitas, márcalos como pendientes. Entrega HTML semántico.",
    "HTML semántico",
  ),
  prompt(
    "refresh-draft",
    "Actualizar borrador antiguo",
    "Propone actualización de un artículo existente.",
    "REFRESH_DRAFT",
    "Compara el contenido entregado con el tema y propón una versión actualizada: qué secciones conservar, cuáles reescribir y qué datos deben verificarse con fuente oficial antes de publicar. No modifiques cifras sin fuente.",
    "HTML con secciones propuestas y lista de verificaciones",
  ),
];
