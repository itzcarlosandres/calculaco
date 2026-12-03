import sanitizeHtmlLib from "sanitize-html";

/**
 * Sanitización de HTML no confiable (respuestas de IA, contenido de usuarios).
 *
 * Todo HTML que provenga de IA o de un editor se considera no confiable: se
 * guarda ya sanitizado y se vuelve a sanitizar al renderizar cuando el origen
 * no es el propio CMS. Nunca se usa `dangerouslySetInnerHTML` sin pasar por aquí.
 */

const ALLOWED_TAGS = [
  "p",
  "br",
  "hr",
  "h2",
  "h3",
  "h4",
  "strong",
  "em",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "img",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "code",
  "pre",
];

const ALLOWED_ATTRIBUTES = {
  a: ["href", "title", "target", "rel"],
  img: ["src", "alt", "width", "height", "loading"],
  th: ["colspan", "rowspan", "scope"],
  td: ["colspan", "rowspan"],
  "*": [],
};

function isExternalLink(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

export function sanitizeContentHtml(html: string): string {
  if (!html) return "";

  return sanitizeHtmlLib(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https", "/"] },
    disallowedTagsMode: "discard",
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? "";
        const external = isExternalLink(href);
        return {
          tagName,
          attribs: {
            ...attribs,
            ...(external
              ? {
                  rel: "noopener noreferrer nofollow",
                  target: "_blank",
                }
              : {}),
          },
        };
      },
      img: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, loading: attribs.loading ?? "lazy" },
      }),
    },
  });
}

/** Texto plano a partir de HTML (para extractos, lectura estimada, metadatos). */
export function htmlToPlainText(html: string): string {
  if (!html) return "";
  const withoutTags = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
  return withoutTags;
}

/** Extracto de longitud controlada a partir de HTML. */
export function excerptFromHtml(html: string, maxLength = 160): string {
  const text = htmlToPlainText(html);
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Lectura estimada en minutos (200 palabras/minuto, mínimo 1). */
export function estimateReadingTime(html: string): number {
  const words = htmlToPlainText(html).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export type TocEntry = { id: string; text: string; level: 2 | 3 };

/** Tabla de contenido a partir de los encabezados h2/h3 del contenido. */
export function extractToc(html: string): TocEntry[] {
  const matches = html.matchAll(/<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi);
  const entries: TocEntry[] = [];
  const used = new Map<string, number>();

  for (const match of matches) {
    const level = Number(match[1]) as 2 | 3;
    const text = htmlToPlainText(match[2] ?? "");
    if (!text) continue;
    const base = slugifyHeading(text);
    const seen = used.get(base) ?? 0;
    used.set(base, seen + 1);
    entries.push({
      id: seen === 0 ? base : `${base}-${seen + 1}`,
      text,
      level,
    });
  }

  return entries;
}

export function slugifyHeading(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Añade `id` a los encabezados para que la tabla de contenido pueda enlazarlos.
 * Se aplica al renderizar, no se persiste.
 */
export function withHeadingAnchors(html: string): string {
  const used = new Map<string, number>();
  return html.replace(
    /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi,
    (_full, level: string, attrs: string, inner: string) => {
      const text = htmlToPlainText(inner);
      if (!text) return `<h${level}${attrs}>${inner}</h${level}>`;
      const base = slugifyHeading(text);
      const seen = used.get(base) ?? 0;
      used.set(base, seen + 1);
      const id = seen === 0 ? base : `${base}-${seen + 1}`;
      const cleanAttrs = attrs.replace(/\s+id="[^"]*"/gi, "");
      return `<h${level}${cleanAttrs} id="${id}">${inner}</h${level}>`;
    },
  );
}
