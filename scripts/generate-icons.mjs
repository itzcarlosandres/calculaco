#!/usr/bin/env node
/**
 * Genera los iconos PNG del PWA a partir de `app/icon.svg`.
 *
 * Se ejecuta una vez y los PNG se versionan en `public/icons/` (el build no
 * necesita sharp). Repetir con `node scripts/generate-icons.mjs` si cambia la
 * marca.
 */
import { readFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";

const svg = readFileSync("app/icon.svg");
const outDir = "public/icons";
mkdirSync(outDir, { recursive: true });

const targets = [
  { file: "icon-192.png", size: 192, padding: 0 },
  { file: "icon-512.png", size: 512, padding: 0 },
  // Maskable: el contenido ocupa el 80% central para no quedar recortado.
  { file: "icon-maskable-512.png", size: 512, padding: 0.1 },
  { file: "apple-touch-icon.png", size: 180, padding: 0 },
];

for (const target of targets) {
  const inner = Math.round(target.size * (1 - target.padding * 2));
  const offset = Math.round((target.size - inner) / 2);

  const foreground = await sharp(svg).resize(inner, inner).png().toBuffer();

  await sharp({
    create: {
      width: target.size,
      height: target.size,
      channels: 4,
      background: { r: 37, g: 99, b: 235, alpha: 1 },
    },
  })
    .composite([{ input: foreground, left: offset, top: offset }])
    .png()
    .toFile(`${outDir}/${target.file}`);

  console.log(`✔ ${outDir}/${target.file}`);
}
