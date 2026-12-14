#!/usr/bin/env node
/**
 * Revalida el contenido del sitio tras un despliegue sin contenedor (cPanel,
 * VPS con systemd, etc.).
 *
 * El build de producción puede ejecutarse sin base de datos (las páginas se
 * generan vacías). Este script llama a `POST /api/revalidate` para que la
 * siguiente petición regenere las páginas con los datos reales.
 *
 * Uso:
 *   SITE_URL=https://tudominio.com REVALIDATE_SECRET=... pnpm revalidate
 *   pnpm revalidate https://tudominio.com <secreto>
 */
const [, , argUrl, argSecret] = process.argv;

const siteUrl = (argUrl ?? process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "")
  .trim()
  .replace(/\/+$/, "");
const secret = (argSecret ?? process.env.REVALIDATE_SECRET ?? "").trim();

if (!siteUrl || !/^https?:\/\//.test(siteUrl)) {
  console.error(
    "[revalidate] Falta la URL del sitio. Uso: SITE_URL=https://tudominio.com REVALIDATE_SECRET=... pnpm revalidate",
  );
  process.exit(1);
}

if (!secret) {
  console.error(
    "[revalidate] Falta REVALIDATE_SECRET. Configúralo en el entorno del servidor y en el panel.",
  );
  process.exit(1);
}

async function main() {
  const endpoint = `${siteUrl}/api/revalidate`;
  console.log(`[revalidate] POST ${endpoint}`);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secret}`,
      "user-agent": "CalculaCO/1.0 (deploy)",
    },
    signal: AbortSignal.timeout(30_000),
  });

  const body = await response.text();

  if (!response.ok) {
    console.error(`[revalidate] ${response.status} ${response.statusText} → ${body}`);
    process.exit(1);
  }

  console.log(`[revalidate] OK ${response.status} → ${body}`);

  // Calienta las rutas principales para que ISR deje contenido real en caché.
  const paths = ["/", "/calculadoras", "/valores-legales", "/blog", "/sitemap.xml"];
  for (const path of paths) {
    try {
      const res = await fetch(`${siteUrl}${path}`, {
        headers: { "user-agent": "CalculaCO/1.0 (warmup)" },
        signal: AbortSignal.timeout(30_000),
      });
      console.log(`[revalidate] ${path} → ${res.status}`);
    } catch (error) {
      console.warn(`[revalidate] ${path} falló: ${error.message}`);
    }
  }
}

main().catch((error) => {
  console.error(`[revalidate] ${error.message}`);
  process.exit(1);
});
