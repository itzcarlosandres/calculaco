import type { MenuLocation } from "@prisma/client";

/**
 * Menús sembrados. Los ítems se regeneran en cada seed (borrar y recrear) para
 * mantener el orden declarativo. El panel administrativo puede modificarlos.
 */

export type SeedMenuItem = {
  label: string;
  url: string;
  icon?: string;
  openInNewTab?: boolean;
};

export type SeedMenu = {
  key: string;
  name: string;
  location: MenuLocation;
  items: SeedMenuItem[];
};

export const menus: SeedMenu[] = [
  {
    key: "header-main",
    name: "Navegación principal",
    location: "HEADER",
    items: [
      { label: "Inicio", url: "/" },
      { label: "Calculadoras", url: "/calculadoras" },
      { label: "Categorías", url: "/categorias" },
      { label: "Blog", url: "/blog" },
      { label: "Guías", url: "/guias" },
    ],
  },
  {
    key: "mobile-main",
    name: "Navegación móvil",
    location: "MOBILE",
    items: [
      { label: "Inicio", url: "/" },
      { label: "Calculadoras", url: "/calculadoras" },
      { label: "Laboral", url: "/calculadoras/laboral" },
      { label: "Financiera", url: "/calculadoras/financiera" },
      { label: "Tributaria", url: "/calculadoras/tributaria" },
      { label: "Herramientas", url: "/calculadoras/herramientas" },
      { label: "Blog", url: "/blog" },
      { label: "Guías", url: "/guias" },
    ],
  },
  {
    key: "footer-institucional",
    name: "Institucional",
    location: "FOOTER",
    items: [
      { label: "Sobre nosotros", url: "/paginas/sobre-nosotros" },
      { label: "Contacto", url: "/contacto" },
      { label: "Metodología de cálculo", url: "/paginas/metodologia-de-calculo" },
      { label: "Política editorial", url: "/paginas/politica-editorial" },
      { label: "Transparencia sobre IA", url: "/paginas/transparencia-ia" },
    ],
  },
  {
    key: "footer-legal",
    name: "Legal",
    location: "FOOTER_LEGAL",
    items: [
      { label: "Política de privacidad", url: "/paginas/privacidad" },
      { label: "Política de cookies", url: "/paginas/cookies" },
      { label: "Términos y condiciones", url: "/paginas/terminos" },
      { label: "Política de correcciones", url: "/paginas/correcciones" },
      { label: "Aviso de responsabilidad", url: "/paginas/aviso-de-responsabilidad" },
    ],
  },
];
