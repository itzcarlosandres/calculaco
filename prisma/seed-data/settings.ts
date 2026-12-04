/**
 * Configuración inicial del sitio (SiteSetting). Se guarda como JSON y se
 * administra desde /admin/configuracion. La publicidad y las analíticas están
 * desactivadas hasta que existan credenciales y autorizaciones reales.
 */

export type SeedSetting = {
  key: string;
  value: unknown;
  description: string;
};

export const siteSettings: SeedSetting[] = [
  {
    key: "site.name",
    value: "CalculaCO",
    description: "Nombre del sitio.",
  },
  {
    key: "site.slogan",
    value: "Calcula fácil. Decide mejor.",
    description: "Eslogan institucional.",
  },
  {
    key: "site.description",
    value:
      "Calculadoras gratuitas para Colombia: salario, prestaciones sociales, impuestos, créditos y herramientas de utilidad.",
    description: "Descripción usada en metadatos y pie de página.",
  },
  {
    key: "site.contactEmail",
    value: "contacto@calculaco.co",
    description: "Correo de contacto público.",
  },
  {
    key: "site.locale",
    value: "es-CO",
    description: "Idioma y región del sitio.",
  },
  {
    key: "site.timezone",
    value: "America/Bogota",
    description: "Zona horaria de referencia.",
  },
  {
    key: "site.currency",
    value: "COP",
    description: "Moneda de referencia.",
  },
  {
    key: "ads.enabled",
    value: false,
    description:
      "Interruptor global de publicidad. Permanece desactivado hasta completar configuración y consentimiento.",
  },
  {
    key: "ads.publisherId",
    value: "",
    description: "Publisher ID de AdSense (ca-pub-…). Nunca debe contener credenciales.",
  },
  {
    key: "ads.adsTxtContent",
    value: "",
    description: "Contenido de /ads.txt cuando AdSense esté habilitado.",
  },
  {
    key: "analytics.enabled",
    value: false,
    description: "Interruptor global de analíticas externas (GA4).",
  },
  {
    key: "analytics.ga4MeasurementId",
    value: "",
    description: "ID de medición de Google Analytics 4 (G-…).",
  },
  {
    key: "consent.mode",
    value: "opt-in",
    description:
      "Modo de consentimiento publicitario. Requiere CMP certificada por Google para tráfico del EEE/Reino Unido.",
  },
  {
    key: "ai.enabled",
    value: false,
    description:
      "Interruptor de generación con IA. Requiere API key configurada y presupuesto aprobado.",
  },
  {
    key: "ai.editorialTone",
    value: "informativo, claro y verificable",
    description: "Tono editorial por defecto para los borradores generados.",
  },
  {
    key: "ai.language",
    value: "es-CO",
    description: "Idioma de generación de contenido.",
  },
  {
    key: "seo.robotsDisallow",
    value: ["/admin", "/api", "/buscar", "/login", "/recuperar-contrasena"],
    description: "Rutas excluidas de indexación desde robots.txt.",
  },
  {
    key: "seo.searchConsoleSite",
    value: "",
    description:
      "Propiedad de Google Search Console. La API requiere credenciales OAuth/service account no configuradas.",
  },
  {
    key: "calculators.disclaimer",
    value:
      "Los resultados son orientativos y no sustituyen asesoría profesional, contable, jurídica o financiera.",
    description: "Aviso mostrado en todas las calculadoras.",
  },
  {
    key: "maintenance.enabled",
    value: false,
    description: "Modo mantenimiento del sitio público.",
  },
];
