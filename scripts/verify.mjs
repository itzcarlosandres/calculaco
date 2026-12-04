#!/usr/bin/env node
/**
 * Verificación integral local (equivalente a la puerta de calidad de CI).
 *
 * Ejecuta en orden: validación del esquema Prisma, typecheck, lint, pruebas
 * unitarias, build de producción y búsqueda de secretos en el árbol versionado.
 *
 * Uso:
 *   node scripts/verify.mjs              # todo
 *   node scripts/verify.mjs --skip-build # sin build (iteración rápida)
 *
 * Sale con código 1 en el primer paso que falle. No sustituye a las pruebas e2e
 * (Playwright), que se ejecutan con `pnpm test:e2e`.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const args = new Set(process.argv.slice(2));
const skipBuild = args.has("--skip-build");

const steps = [
  {
    name: "Prisma (validación del esquema)",
    command: "pnpm",
    args: ["exec", "prisma", "validate"],
  },
  {
    name: "TypeScript (strict, sin emitir)",
    command: "pnpm",
    args: ["exec", "tsc", "--noEmit"],
  },
  {
    name: "ESLint",
    command: "pnpm",
    args: ["exec", "eslint", "."],
  },
  {
    name: "Pruebas unitarias y de integración",
    command: "pnpm",
    args: ["exec", "vitest", "run"],
  },
  ...(skipBuild
    ? []
    : [
        {
          name: "Build de producción",
          command: "pnpm",
          args: ["build"],
        },
      ]),
];

const isWindows = process.platform === "win32";

function runStep(step) {
  process.stdout.write(`\n▶ ${step.name}\n`);
  const result = spawnSync(step.command, step.args, {
    stdio: "inherit",
    shell: isWindows,
    env: process.env,
  });

  if (result.status !== 0) {
    console.error(`\n✖ Falló: ${step.name} (código ${result.status ?? "?"})`);
    process.exit(result.status ?? 1);
  }
  console.log(`✔ ${step.name}`);
}

/** Busca patrones de secreto en archivos de código versionados. */
function scanForSecrets() {
  process.stdout.write("\n▶ Búsqueda de secretos\n");

  // Los archivos de credenciales locales pueden existir (ignorados por git):
  // lo que no debe ocurrir es que estén VERSIONADOS.
  const credentialFiles = [".env", ".env.local", ".dev-admin.txt"];
  for (const file of credentialFiles) {
    const tracked = spawnSync("git", ["ls-files", "--error-unmatch", file], {
      stdio: "ignore",
      shell: isWindows,
    });
    if (tracked.status === 0) {
      console.error(`✖ Archivo con credenciales versionado en git: ${file}`);
      process.exit(1);
    }
  }

  const suspicious = [
    /sk-[A-Za-z0-9]{20,}/,
    // URL de PostgreSQL con credenciales: se excluyen hosts locales y los
    // marcadores de plantilla habituales de la documentación.
    /postgres(?:ql)?:\/\/(?!usuario:|user:|postgres:postgres@)[^\s"'@/]+:[^\s"'@/]{8,}@(?!127\.0\.0\.1|localhost|db\b)/i,
  ];

  const extensions = new Set([
    ".ts",
    ".tsx",
    ".js",
    ".mjs",
    ".json",
    ".md",
    ".yml",
    ".yaml",
    ".sql",
  ]);
  const ignore = new Set([
    "node_modules",
    ".next",
    ".git",
    "storage",
    "coverage",
    "playwright-report",
    "test-results",
  ]);

  const findings = [];

  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (ignore.has(entry.name)) continue;
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      const extension = fullPath.slice(fullPath.lastIndexOf("."));
      if (!extensions.has(extension)) continue;

      const content = readFileSync(fullPath, "utf8");
      for (const pattern of suspicious) {
        const match = content.match(pattern);
        if (match) findings.push(`${fullPath}: ${match[0].slice(0, 14)}…`);
      }
    }
  }

  walk(".");
  if (findings.length > 0) {
    console.error("✖ Posibles secretos encontrados:");
    for (const finding of findings) console.error(`   ${finding}`);
    process.exit(1);
  }

  console.log("✔ Sin secretos evidentes en el árbol versionado");
}

for (const step of steps) runStep(step);
scanForSecrets();

console.log("\n✅ Verificación integral completada");
