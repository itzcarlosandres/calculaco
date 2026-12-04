import type { PageStatus } from "@prisma/client";

/**
 * Páginas institucionales y legales administrables.
 *
 * IMPORTANTE: estos textos son un borrador operativo redactado para el sitio.
 * Deben revisarse y adaptarse a la normativa colombiana de protección de datos
 * (Ley 1581 de 2012 y Decreto 1377 de 2013) y validarse con un abogado antes de
 * la publicación definitiva. Así se declara en docs/STATUS.md.
 */

export type SeedPage = {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  contentHtml: string;
  status: PageStatus;
  isSystem: boolean;
};

const DISCLAIMER = `
<p class="disclaimer"><strong>Aviso:</strong> CalculaCO entrega herramientas de apoyo
orientativo. Los resultados no constituyen asesoría laboral, contable, tributaria,
jurídica ni financiera, y no sustituyen la revisión de un profesional ni la
normativa vigente al momento de la operación.</p>`;

export const pages: SeedPage[] = [
  {
    slug: "sobre-nosotros",
    title: "Sobre CalculaCO",
    seoTitle: "Sobre nosotros | CalculaCO",
    seoDescription:
      "CalculaCO es una plataforma de calculadoras gratuitas para Colombia: laborales, financieras, tributarias y de utilidad.",
    status: "PUBLISHED",
    isSystem: false,
    contentHtml: `
<h2>Qué hacemos</h2>
<p>CalculaCO reúne en un solo lugar las calculadoras que más necesitan los
colombianos: liquidaciones laborales, prestaciones sociales, aportes, recargos,
créditos, intereses, IVA, GMF, UVT y herramientas de fecha y conversión.</p>
<p>Cada herramienta se apoya en fórmulas documentadas y en parámetros legales con
vigencia verificable. Cuando un valor oficial no está confirmado, la calculadora
lo indica y bloquea el resultado en lugar de estimar una cifra.</p>

<h2>Cómo trabajamos</h2>
<ul>
  <li><strong>Fórmulas deterministas:</strong> las operaciones se ejecutan con
  funciones verificables; la inteligencia artificial nunca calcula.</li>
  <li><strong>Fuentes identificadas:</strong> cada parámetro registra su fuente,
  referencia normativa y fecha de verificación.</li>
  <li><strong>Revisión humana:</strong> ningún contenido legal, laboral o
  tributario generado con IA se publica sin aprobación editorial.</li>
  <li><strong>Privacidad por diseño:</strong> los datos que escribes en una
  calculadora no se almacenan.</li>
</ul>

<h2>Quiénes somos</h2>
<p>CalculaCO es un proyecto editorial independiente. No representa a entidades
públicas, cajas de compensación, bancos ni agremiaciones. Las calculadoras son
gratuitas y el sitio puede financiarse mediante publicidad claramente
identificada.</p>

<h2>Contacto</h2>
<p>Escríbenos desde la página de <a href="/contacto">contacto</a> para reportar
errores, sugerir herramientas o solicitar correcciones.</p>
${DISCLAIMER}`,
  },
  {
    slug: "metodologia-de-calculo",
    title: "Metodología de cálculo",
    seoTitle: "Metodología de cálculo | CalculaCO",
    seoDescription:
      "Cómo CalculaCO obtiene, verifica y aplica parámetros legales y fórmulas en cada calculadora.",
    status: "PUBLISHED",
    isSystem: true,
    contentHtml: `
<h2>Principio general</h2>
<p>Cada calculadora ejecuta una función determinista: con las mismas entradas y
los mismos parámetros legales, el resultado es siempre el mismo. La inteligencia
artificial no interviene en ningún cálculo.</p>

<h2>Parámetros legales por vigencia</h2>
<p>Salario mínimo, auxilio de transporte, UVT, jornada, porcentajes de aportes y
recargos se almacenan como parámetros con fecha de inicio y fin de vigencia, fuente
oficial, referencia normativa y fecha de verificación. Al calcular con un periodo
histórico, la herramienta usa los valores vigentes en ese periodo.</p>

<h2>Cuando un dato no está verificado</h2>
<p>Si un parámetro obligatorio no ha sido confirmado con fuente oficial, la
calculadora muestra un bloqueo explícito. Preferimos no entregar un resultado
antes que entregar una cifra sin respaldo.</p>

<h2>Redondeo</h2>
<p>Los importes se calculan con aritmética decimal y se redondean al peso con
criterio HALF_UP en los puntos que define cada concepto. El desglose muestra las
operaciones para que puedas revisarlas.</p>

<h2>Trazabilidad</h2>
<p>Cada herramienta indica su fecha de última revisión y sus fuentes. Las
modificaciones de parámetros quedan registradas en el historial de versiones y en
la auditoría del panel administrativo.</p>
${DISCLAIMER}`,
  },
  {
    slug: "politica-editorial",
    title: "Política editorial",
    seoTitle: "Política editorial | CalculaCO",
    seoDescription:
      "Proceso editorial de CalculaCO: investigación, generación asistida, validación, revisión humana y publicación.",
    status: "PUBLISHED",
    isSystem: true,
    contentHtml: `
<h2>Proceso editorial</h2>
<p>Idea → investigación documental → generación (asistida o manual) → validación
→ revisión humana → aprobación → publicación. Ningún borrador se publica
automáticamente.</p>

<h2>Uso de inteligencia artificial</h2>
<p>La IA puede proponer ideas, esquemas, títulos y borradores. Sus resultados se
tratan como material no confiable: se sanitizan y se revisan antes de publicar.
La IA no calcula resultados de las herramientas ni firma contenidos.</p>

<h2>Uso de fuentes</h2>
<p>Solo se citan fuentes consultadas y verificables. No se publican leyes,
decretos, estadísticas ni enlaces inventados. Cuando una afirmación no puede
respaldarse, se retira o se marca como pendiente.</p>

<h2>Correcciones</h2>
<p>Los errores detectados se corrigen y se documentan según la
<a href="/paginas/correcciones">política de correcciones</a>.</p>

<h2>Independencia</h2>
<p>Las recomendaciones editoriales no se subordinan a anunciantes. La publicidad
está separada del contenido y se identifica como tal.</p>
${DISCLAIMER}`,
  },
  {
    slug: "correcciones",
    title: "Política de correcciones",
    seoTitle: "Política de correcciones | CalculaCO",
    seoDescription:
      "Cómo reportar errores en CalculaCO y cómo se corrigen y documentan los contenidos.",
    status: "PUBLISHED",
    isSystem: true,
    contentHtml: `
<h2>Cómo reportar un error</h2>
<p>Escribe desde la página de <a href="/contacto">contacto</a> indicando la
calculadora o el artículo, el resultado esperado, el obtenido y la fuente que
respalda tu observación. Los reportes de errores de cálculo tienen prioridad.</p>

<h2>Qué ocurre después</h2>
<ol>
  <li>Se registra el reporte y se revisa la fórmula y los parámetros usados.</li>
  <li>Si hay un error confirmado, se corrige el motor de cálculo, el parámetro o
  el contenido.</li>
  <li>Se actualiza la fecha de última revisión de la herramienta.</li>
  <li>El cambio queda registrado en el historial y, cuando aplica, se notifica
  en la página afectada.</li>
</ol>

<h2>Plazos</h2>
<p>Nos comprometemos a revisar los reportes de errores de cálculo en un plazo
objetivo de cinco días hábiles y a publicar la corrección lo antes posible.</p>
${DISCLAIMER}`,
  },
  {
    slug: "transparencia-ia",
    title: "Transparencia sobre el uso de inteligencia artificial",
    seoTitle: "Transparencia sobre IA | CalculaCO",
    seoDescription:
      "Qué hace y qué no hace la inteligencia artificial en CalculaCO, y cómo se supervisa su uso.",
    status: "PUBLISHED",
    isSystem: true,
    contentHtml: `
<h2>Para qué usamos IA</h2>
<ul>
  <li>Proponer ideas, títulos y esquemas de artículos.</li>
  <li>Redactar borradores de contenido editorial que luego revisa una persona.</li>
  <li>Mejorar redacción, ortografía y metadescripciones.</li>
  <li>Documentar de forma preliminar el contenido explicativo de una calculadora.</li>
</ul>

<h2>Para qué NO usamos IA</h2>
<ul>
  <li>No calcula los resultados de las herramientas: eso lo hacen fórmulas
  deterministas y verificables.</li>
  <li>No publica contenido automáticamente.</li>
  <li>No inventa fuentes, leyes, decretos ni estadísticas; si no hay fuente
  verificada, el contenido no se publica.</li>
  <li>No tiene acceso a Internet salvo que se le adjunten documentos oficiales
  como contexto, y no afirma haber consultado fuentes que no recibió.</li>
</ul>

<h2>Supervisión</h2>
<p>Todo borrador pasa por revisión humana y aprobación editorial antes de
publicarse. Las generaciones quedan registradas con su consumo de tokens y costo
estimado en el panel administrativo.</p>

<h2>Datos personales</h2>
<p>La IA no recibe los datos que escribes en las calculadoras. Los formularios de
cálculo no envían salarios, deudas ni ingresos a ningún proveedor de IA ni a
plataformas analíticas.</p>
${DISCLAIMER}`,
  },
  {
    slug: "privacidad",
    title: "Política de privacidad",
    seoTitle: "Política de privacidad | CalculaCO",
    seoDescription:
      "Tratamiento de datos personales en CalculaCO conforme a la legislación colombiana de protección de datos.",
    status: "PUBLISHED",
    isSystem: true,
    contentHtml: `
<h2>Responsable del tratamiento</h2>
<p>CalculaCO es responsable de los datos personales que recibe a través de este
sitio. Canal de atención: <a href="/contacto">contacto</a>.</p>

<h2>Qué datos tratamos</h2>
<ul>
  <li><strong>Datos de contacto:</strong> nombre, correo y mensaje cuando usas el
  formulario de contacto o sugerencias.</li>
  <li><strong>Datos de navegación:</strong> eventos agregados de uso (herramienta
  consultada, búsqueda interna, página visitada), con identificadores técnicos
  hasheados.</li>
  <li><strong>Datos de administración:</strong> nombre, correo y credenciales del
  personal autorizado del panel.</li>
</ul>

<h2>Datos que NO almacenamos</h2>
<p>Los salarios, deudas, ingresos y demás valores que escribes en una calculadora
se procesan para generar el resultado y no se guardan ni se envían a plataformas
analíticas, salvo que exista consentimiento explícito y una finalidad justificada.</p>

<h2>Finalidades</h2>
<p>Operar el sitio, responder solicitudes, corregir errores, medir uso agregado del
contenido, cumplir obligaciones legales y prevenir abuso o fraude.</p>

<h2>Derechos del titular</h2>
<p>Puedes conocer, actualizar, rectificar y solicitar la supresión de tus datos, así
como revocar la autorización, escribiendo al canal de contacto. Responderemos en
los plazos previstos por la Ley 1581 de 2012 y el Decreto 1377 de 2013.</p>

<h2>Conservación y seguridad</h2>
<p>Conservamos los datos solo el tiempo necesario para la finalidad. Aplicamos
cifrado de secretos, control de acceso, registro de auditoría y limitación de
acceso a la información.</p>

<h2>Transferencias</h2>
<p>No vendemos datos personales. Si un proveedor tecnológico trata datos por
encargo, se documenta y se exige un nivel adecuado de protección.</p>
${DISCLAIMER}`,
  },
  {
    slug: "cookies",
    title: "Política de cookies",
    seoTitle: "Política de cookies | CalculaCO",
    seoDescription:
      "Qué cookies usa CalculaCO, para qué sirven y cómo puedes gestionarlas.",
    status: "PUBLISHED",
    isSystem: true,
    contentHtml: `
<h2>Qué son las cookies</h2>
<p>Son archivos pequeños que el navegador guarda para recordar información entre
visitas, como tu preferencia de tema o la sesión del panel administrativo.</p>

<h2>Cookies necesarias</h2>
<ul>
  <li><strong>Preferencia de tema</strong> (claro u oscuro).</li>
  <li><strong>Sesión del panel administrativo:</strong> cookie HttpOnly, Secure y
  SameSite, imprescindible para autenticar al personal autorizado.</li>
  <li><strong>Consentimiento publicitario:</strong> registra tu decisión sobre
  cookies no esenciales.</li>
</ul>

<h2>Cookies opcionales</h2>
<p>La publicidad (Google AdSense) y las analíticas (Google Analytics 4) están
<strong>desactivadas por defecto</strong>. Solo se activan si el sitio las habilita
y tú otorgas consentimiento. Para tráfico del Espacio Económico Europeo y Reino
Unido se requiere una CMP certificada por Google.</p>

<h2>Cómo gestionarlas</h2>
<p>Puedes borrar o bloquear cookies desde la configuración de tu navegador. Si
bloqueas las cookies necesarias, algunas funciones (como la sesión del panel) no
estarán disponibles.</p>
${DISCLAIMER}`,
  },
  {
    slug: "terminos",
    title: "Términos y condiciones",
    seoTitle: "Términos y condiciones | CalculaCO",
    seoDescription:
      "Condiciones de uso de las calculadoras y contenidos de CalculaCO.",
    status: "PUBLISHED",
    isSystem: true,
    contentHtml: `
<h2>Aceptación</h2>
<p>Al utilizar CalculaCO aceptas estos términos. Si no estás de acuerdo, te
pedimos no usar el sitio.</p>

<h2>Naturaleza del servicio</h2>
<p>Las calculadoras y contenidos son herramientas de apoyo informativo y
orientativo. No constituyen asesoría profesional ni generan relación laboral,
contable, jurídica o financiera alguna.</p>

<h2>Uso permitido</h2>
<p>Puedes usar el sitio para fines personales o profesionales lícitos. No está
permitido intentar acceder a áreas restringidas, automatizar la extracción masiva
de contenido, interferir con la seguridad del sitio, ni usar la plataforma para
actividades fraudulentas.</p>

<h2>Exactitud y disponibilidad</h2>
<p>Procuramos que los parámetros y fórmulas estén actualizados y verificados, pero
la normativa puede cambiar. El uso de los resultados es responsabilidad del
usuario. El servicio se presta "tal como está" y puede suspenderse por
mantenimiento.</p>

<h2>Propiedad intelectual</h2>
<p>Los contenidos editoriales y el código de CalculaCO están protegidos. Las
citas de fuentes oficiales pertenecen a sus autores.</p>

<h2>Publicidad</h2>
<p>El sitio puede mostrar publicidad identificada como tal. Los anunciantes no
intervienen en el contenido editorial ni en las fórmulas de las calculadoras.</p>

<h2>Modificaciones</h2>
<p>Podemos actualizar estos términos; la versión vigente se publicará en esta
página con su fecha de revisión.</p>
${DISCLAIMER}`,
  },
  {
    slug: "aviso-de-responsabilidad",
    title: "Aviso de responsabilidad",
    seoTitle: "Aviso de responsabilidad | CalculaCO",
    seoDescription:
      "Alcance y limitaciones de los resultados entregados por las calculadoras de CalculaCO.",
    status: "PUBLISHED",
    isSystem: true,
    contentHtml: `
<h2>Resultados orientativos</h2>
<p>Las calculadoras de CalculaCO entregan resultados de apoyo. Aunque las fórmulas
son deterministas y los parámetros se verifican contra fuentes oficiales, el
resultado depende de los datos que ingreses y de la normativa aplicable a tu caso
concreto.</p>

<h2>No es asesoría profesional</h2>
<p>Ninguna herramienta sustituye la asesoría de un contador público, abogado
laboralista, asesor tributario o entidad oficial competente.</p>

<h2>Casos particulares</h2>
<p>Convenciones colectivas, pactos, fallos judiciales, regímenes especiales,
acuerdos con empleadores o situaciones no previstas pueden cambiar el resultado.
Si tu caso es particular, valida la información con la fuente oficial o con un
profesional.</p>

<h2>Uso de los resultados</h2>
<p>Eres responsable del uso que des a los resultados. CalculaCO no responde por
decisiones tomadas con base en la información del sitio.</p>

<h2>Reporte de errores</h2>
<p>Si detectas una inexactitud, repórtala en la página de
<a href="/contacto">contacto</a>. Corregiremos lo que corresponda según nuestra
<a href="/paginas/correcciones">política de correcciones</a>.</p>
${DISCLAIMER}`,
  },
];
