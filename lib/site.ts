/**
 * Fuente única de verdad de la identidad y la navegación del sitio.
 *
 * Lo consumen `components/layout/*` (header, footer, menú móvil) y la metadata
 * de `app/layout.tsx`. Cualquier enlace nuevo debe agregarse aquí y no
 * duplicarse dentro de un componente.
 *
 * Nota: las rutas apuntan a páginas que se construyen en el workstream de
 * contenido (task-13). Los slugs de calculadoras siguen el contrato de
 * `calculators/types.ts` (categorías: laboral, financiera, tributaria,
 * herramientas).
 */

export type NavItem = {
  label: string;
  href: string;
  /** Descripción corta para el menú móvil y los buscadores del sitio. */
  description?: string;
  /**
   * Clave del icono Lucide. Se resuelve en `components/layout/nav-icons.tsx`
   * (mapa explícito para no arrastrar toda la librería al bundle).
   */
  icon?: string;
};

export type FooterColumn = {
  title: string;
  links: NavItem[];
};

export type SocialLink = {
  label: string;
  href: string;
  /** Nombre del icono Lucide (kebab-case se resuelve en el componente). */
  icon: string;
};

/**
 * Normaliza `NEXT_PUBLIC_SITE_URL` a un origen absoluto válido. Si la variable
 * falta o no es una URL, se usa el servidor local de desarrollo (puerto 3200)
 * en lugar de romper el build por `metadataBase`.
 */
function resolveSiteUrl(value: string | undefined): string {
  const fallback = "http://localhost:3200";
  if (!value) return fallback;
  try {
    return new URL(value).origin;
  } catch {
    return fallback;
  }
}

const siteUrl = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export const siteConfig = {
  name: "CalculaCO",
  shortName: "CalculaCO",
  /** Eslogan oficial de la marca. */
  tagline: "Calcula fácil. Decide mejor.",
  description:
    "Calculadoras laborales, financieras, tributarias y de utilidad para Colombia. Resultados claros, fórmulas explicadas y parámetros oficiales verificados.",
  /** URL absoluta base (metadata, sitemap, JSON-LD). */
  url: siteUrl,
  locale: "es-CO",
  lang: "es-CO",
  country: "Colombia",
  /**
   * Correo público de contacto. Es un dato operativo del proyecto: debe
   * confirmarse el buzón real antes del despliegue en producción.
   */
  contactEmail: "contacto@calculaco.co",
  contactResponseTime: "Respondemos en un plazo máximo de 5 días hábiles.",
  navigation: [
    {
      label: "Inicio",
      href: "/",
      icon: "home",
      description: "Herramientas gratuitas para Colombia",
    },
    {
      label: "Calculadoras",
      href: "/calculadoras",
      icon: "calculator",
      description: "Catálogo completo de herramientas",
    },
    {
      label: "Categorías",
      href: "/categorias",
      icon: "layout-grid",
      description: "Laboral, financiera, tributaria y utilidades",
    },
    {
      label: "Blog",
      href: "/blog",
      icon: "newspaper",
      description: "Análisis y novedades",
    },
    {
      label: "Guías",
      href: "/guias",
      icon: "book-open",
      description: "Explicaciones paso a paso",
    },
  ] satisfies NavItem[],
  /**
   * Categorías de calculadoras para el menú móvil y los accesos rápidos.
   * Reflejan la taxonomía fija del producto (`calculators/types.ts`).
   */
  menuCategories: [
    {
      label: "Laboral",
      href: "/calculadoras/laboral",
      icon: "briefcase",
      description: "Nómina, prestaciones y aportes",
    },
    {
      label: "Financiera",
      href: "/calculadoras/financiera",
      icon: "landmark",
      description: "Créditos, intereses y ahorro",
    },
    {
      label: "Tributaria",
      href: "/calculadoras/tributaria",
      icon: "receipt",
      description: "IVA, GMF, UVT y retenciones",
    },
    {
      label: "Herramientas",
      href: "/calculadoras/herramientas",
      icon: "wrench",
      description: "Fechas, unidades y conversiones",
    },
  ] satisfies NavItem[],
  /** Acciones rápidas del header (además del buscador). */
  headerActions: {
    search: { label: "Buscar", href: "/buscar" },
    cta: { label: "Ver calculadoras", href: "/calculadoras" },
  },
  /** Columnas del pie de página. */
  footerColumns: [
    {
      title: "Categorías",
      links: [
        { label: "Calculadoras laborales", href: "/calculadoras/laboral" },
        { label: "Calculadoras financieras", href: "/calculadoras/financiera" },
        { label: "Calculadoras tributarias", href: "/calculadoras/tributaria" },
        { label: "Herramientas y utilidades", href: "/calculadoras/herramientas" },
      ],
    },
    {
      title: "Calculadoras populares",
      links: [
        {
          label: "Liquidación laboral",
          href: "/calculadoras/laboral/liquidacion-laboral",
        },
        {
          label: "Prima de servicios",
          href: "/calculadoras/laboral/prima-de-servicios",
        },
        { label: "Cesantías", href: "/calculadoras/laboral/cesantias" },
        { label: "Horas extras", href: "/calculadoras/laboral/horas-extras" },
        { label: "Salario neto", href: "/calculadoras/laboral/salario-neto" },
        { label: "Préstamos", href: "/calculadoras/financiera/prestamos" },
      ],
    },
    {
      title: "Institucional",
      links: [
        { label: "Sobre nosotros", href: "/paginas/sobre-nosotros" },
        { label: "Valores legales por año", href: "/valores-legales" },
        {
          label: "Metodología de cálculo",
          href: "/paginas/metodologia-de-calculo",
        },
        { label: "Política editorial", href: "/paginas/politica-editorial" },
        { label: "Transparencia sobre IA", href: "/paginas/transparencia-ia" },
        { label: "Blog", href: "/blog" },
        { label: "Guías", href: "/guias" },
        { label: "Contacto", href: "/contacto" },
      ],
    },
    {
      title: "Legal",
      links: [
        { label: "Política de privacidad", href: "/paginas/privacidad" },
        { label: "Política de cookies", href: "/paginas/cookies" },
        { label: "Términos y condiciones", href: "/paginas/terminos" },
        { label: "Política de correcciones", href: "/paginas/correcciones" },
        {
          label: "Aviso de responsabilidad",
          href: "/paginas/aviso-de-responsabilidad",
        },
      ],
    },
  ] satisfies FooterColumn[],
  /**
   * Redes sociales. Se deja vacío a propósito: no se inventan cuentas ni URLs.
   * Cuando existan perfiles reales, agregar aquí `{ label, href, icon }` y el
   * footer los renderizará; mientras esté vacío, la sección no se muestra.
   */
  social: [] as SocialLink[],
  /** Aviso de responsabilidad mostrado en el pie de página. */
  disclaimer:
    "CalculaCO entrega herramientas de estimación con fines informativos y educativos. Los resultados no constituyen asesoría legal, contable ni financiera, ni reemplazan la liquidación oficial de un empleador, una entidad financiera o la DIAN. Verifica siempre los valores vigentes y consulta a un profesional antes de tomar decisiones.",
  legalNote:
    "Impuestos, aportes y prestaciones cambian cada año: cada calculadora indica la vigencia y la fuente de sus parámetros.",
} as const;

export type SiteConfig = typeof siteConfig;
