import type { PermissionKey } from "@/lib/permissions";

/**
 * Navegación del panel administrativo.
 *
 * Declara las 21 secciones agrupadas del panel. Las rutas cuyo contenido
 * pertenece a otro workstream se marcan con `status: "pending"`: el sidebar las
 * muestra como no disponibles (con una etiqueta honesta) hasta que su página
 * exista; para habilitarlas basta cambiar el estado a `"ready"`.
 */

export type AdminNavIcon =
  | "dashboard"
  | "calculators"
  | "categories"
  | "legal-parameters"
  | "indicators"
  | "articles"
  | "pages"
  | "media"
  | "menus"
  | "comments"
  | "ai-studio"
  | "ai-queue"
  | "seo"
  | "ads"
  | "redirects"
  | "analytics"
  | "users"
  | "roles"
  | "backups"
  | "audit"
  | "settings";

export type AdminNavItem = {
  key: string;
  label: string;
  href: string;
  icon: AdminNavIcon;
  /** Permiso mínimo para ver el elemento en el sidebar. */
  permission: PermissionKey;
  /** `ready` = página implementada; `pending` = ruta de otro workstream. */
  status: "ready" | "pending";
};

export type AdminNavGroup = {
  key: string;
  label: string;
  items: AdminNavItem[];
};

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    key: "principal",
    label: "General",
    items: [
      {
        key: "dashboard",
        label: "Dashboard",
        href: "/admin",
        icon: "dashboard",
        permission: "dashboard.view",
        status: "ready",
      },
    ],
  },
  {
    key: "catalogo",
    label: "Catálogo",
    items: [
      {
        key: "calculadoras",
        label: "Calculadoras",
        href: "/admin/calculadoras",
        icon: "calculators",
        permission: "calculator.view",
        status: "ready",
      },
      {
        key: "categorias",
        label: "Categorías",
        href: "/admin/categorias",
        icon: "categories",
        permission: "category.manage",
        status: "ready",
      },
      {
        key: "parametros-legales",
        label: "Parámetros legales",
        href: "/admin/parametros-legales",
        icon: "legal-parameters",
        permission: "param.view",
        status: "ready",
      },
      {
        key: "indicadores",
        label: "Indicadores",
        href: "/admin/indicadores",
        icon: "indicators",
        permission: "param.view",
        status: "ready",
      },
    ],
  },
  {
    key: "contenido",
    label: "Contenido",
    items: [
      {
        key: "articulos",
        label: "Artículos",
        href: "/admin/articulos",
        icon: "articles",
        permission: "article.view",
        status: "ready",
      },
      {
        key: "paginas",
        label: "Páginas",
        href: "/admin/paginas",
        icon: "pages",
        permission: "page.manage",
        status: "ready",
      },
      {
        key: "multimedia",
        label: "Multimedia",
        href: "/admin/multimedia",
        icon: "media",
        permission: "media.manage",
        status: "ready",
      },
      {
        key: "menus",
        label: "Menús",
        href: "/admin/menus",
        icon: "menus",
        permission: "menu.manage",
        status: "ready",
      },
      {
        key: "comentarios",
        label: "Comentarios",
        href: "/admin/comentarios",
        icon: "comments",
        permission: "comment.manage",
        status: "ready",
      },
    ],
  },
  {
    key: "ia",
    label: "IA",
    items: [
      {
        key: "ai-studio",
        label: "AI Studio",
        href: "/admin/ia",
        icon: "ai-studio",
        permission: "ai.view",
        status: "ready",
      },
      {
        key: "ai-cola",
        label: "Cola de generación",
        href: "/admin/ia/cola",
        icon: "ai-queue",
        permission: "ai.job.manage",
        status: "ready",
      },
    ],
  },
  {
    key: "crecimiento",
    label: "Crecimiento",
    items: [
      {
        key: "seo",
        label: "SEO",
        href: "/admin/seo",
        icon: "seo",
        permission: "seo.manage",
        status: "ready",
      },
      {
        key: "publicidad",
        label: "Publicidad",
        href: "/admin/publicidad",
        icon: "ads",
        permission: "ads.manage",
        status: "ready",
      },
      {
        key: "redirecciones",
        label: "Redirecciones",
        href: "/admin/redirecciones",
        icon: "redirects",
        permission: "redirect.manage",
        status: "ready",
      },
      {
        key: "analiticas",
        label: "Analíticas",
        href: "/admin/analiticas",
        icon: "analytics",
        permission: "analytics.view",
        status: "ready",
      },
    ],
  },
  {
    key: "sistema",
    label: "Sistema",
    items: [
      {
        key: "usuarios",
        label: "Usuarios",
        href: "/admin/usuarios",
        icon: "users",
        permission: "user.view",
        status: "ready",
      },
      {
        key: "roles",
        label: "Roles",
        href: "/admin/roles",
        icon: "roles",
        permission: "role.manage",
        status: "ready",
      },
      {
        key: "respaldos",
        label: "Respaldos",
        href: "/admin/respaldos",
        icon: "backups",
        permission: "backup.view",
        status: "ready",
      },
      {
        key: "auditoria",
        label: "Auditoría",
        href: "/admin/auditoria",
        icon: "audit",
        permission: "audit.view",
        status: "ready",
      },
      {
        key: "configuracion",
        label: "Configuración",
        href: "/admin/configuracion",
        icon: "settings",
        permission: "settings.manage",
        status: "ready",
      },
    ],
  },
];

/** Todos los elementos declarados, en orden. */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap(
  (group) => group.items,
);

/**
 * Grupos visibles para un conjunto de permisos, ocultando también los grupos que
 * quedan vacíos. Función pura (probada en tests/unit/admin).
 */
export function filterNavGroups(
  permissions: readonly string[],
): AdminNavGroup[] {
  const allowed = new Set(permissions);
  return ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => allowed.has(item.permission)),
  })).filter((group) => group.items.length > 0);
}

/** Páginas del panel que no son una sección del sidebar. */
const EXTRA_PAGE_LABELS: Record<string, string> = {
  "/admin/buscar": "Buscar en el panel",
  "/admin/sin-permiso": "Acceso denegado",
};

/** Elemento de navegación que corresponde a una ruta (el más específico). */
export function findNavItem(pathname: string): AdminNavItem | null {
  const clean = pathname.split("?")[0]?.split("#")[0] ?? pathname;
  let match: AdminNavItem | null = null;
  for (const item of ADMIN_NAV_ITEMS) {
    if (clean === item.href || clean.startsWith(`${item.href}/`)) {
      if (!match || item.href.length > match.href.length) match = item;
    }
  }
  if (match) return match;
  // `/admin` es la raíz exacta del dashboard (evita que coincida con todo).
  return null;
}

/** Nombre visible del recurso por su segmento de ruta. */
const SEGMENT_LABELS: Record<string, string> = {
  nueva: "Nueva",
  nuevo: "Nuevo",
  editar: "Editar",
  detalle: "Detalle",
};

function dynamicSegmentLabel(
  baseHref: string,
  segment: string,
): string {
  if (segment in SEGMENT_LABELS) return SEGMENT_LABELS[segment] ?? segment;
  const decoded = decodeURIComponent(segment);
  switch (baseHref) {
    case "/admin/parametros-legales":
      return decoded;
    case "/admin/calculadoras":
    case "/admin/categorias":
    case "/admin/usuarios":
      return "Editar";
    case "/admin/auditoria":
      return "Detalle";
    default:
      return decoded;
  }
}

export type AdminBreadcrumb = {
  label: string;
  href?: string;
};

/**
 * Migas de pan derivadas de la ruta. El último elemento es la página actual
 * (sin enlace); los intermedios conservan su enlace.
 */
export function resolveBreadcrumbs(pathname: string): AdminBreadcrumb[] {
  const clean = pathname.split("?")[0]?.split("#")[0] ?? pathname;
  if (clean === "/admin" || clean === "/admin/") {
    return [{ label: "Panel" }, { label: "Dashboard" }];
  }

  const item = findNavItem(clean);
  if (!item) {
    const extra = EXTRA_PAGE_LABELS[clean];
    return [
      { label: "Panel", href: "/admin" },
      { label: extra ?? "Panel administrativo" },
    ];
  }

  const rest = clean.slice(item.href.length).split("/").filter(Boolean);

  if (rest.length === 0) {
    return [
      { label: "Panel", href: "/admin" },
      { label: item.label },
    ];
  }

  const crumbs: AdminBreadcrumb[] = [
    { label: "Panel", href: "/admin" },
    { label: item.label, href: item.href },
  ];

  rest.forEach((segment, index) => {
    const isLast = index === rest.length - 1;
    crumbs.push({
      label: dynamicSegmentLabel(item.href, segment),
      ...(isLast ? {} : { href: `${item.href}/${rest.slice(0, index + 1).join("/")}` }),
    });
  });

  return crumbs;
}
