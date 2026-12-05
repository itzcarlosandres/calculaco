#!/usr/bin/env node
/**
 * Actualiza los indicadores económicos con datos oficiales.
 *
 * Fuentes:
 * - TRM (Tasa Representativa del Mercado): dataset de la Superintendencia
 *   Financiera publicado en datos.gov.co (`ceyp-9c7c`).
 * - IPC mensual y anual: anexos XLSX del DANE del último periodo publicado
 *   (`anex-IPC-Variacion-*.xlsx` y `anex-IPC-Indices-*.xlsx`).
 *
 * Requiere `openpyxl` para leer XLSX: define `PYTHON_BIN` si el intérprete del
 * sistema no lo tiene. Los valores se registran con su fuente, periodo y fecha de
 * verificación; nunca se estiman.
 *
 * Uso: node scripts/update-indicators.mjs [--dry-run]
 */
import "dotenv/config";

import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const dryRun = process.argv.includes("--dry-run");
const PYTHON_BIN = process.env.PYTHON_BIN?.trim() || "python";
const DANE_IPC_PAGE =
  "https://www.dane.gov.co/index.php/estadisticas-por-tema/precios-y-costos/indice-de-precios-al-consumidor-ipc";
const TRM_DATASET = "https://www.datos.gov.co/resource/ceyp-9c7c.json";
const TRM_PAGE = "https://www.datos.gov.co/Econom-a-y-Finanzas/TRM/ceyp-9c7c";

function log(message) {
  console.log(`[indicadores] ${message}`);
}

function fail(message) {
  console.error(`\n[indicadores] ✖ ${message}\n`);
  process.exit(1);
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { "user-agent": "CalculaCO/1.0 (indicadores)" },
  });
  if (!response.ok) throw new Error(`${url} → HTTP ${response.status}`);
  return response.text();
}

// ---------------------------------------------------------------------------
// 1. TRM (Superfinanciera vía datos.gov.co)
// ---------------------------------------------------------------------------
async function fetchTrm() {
  const rows = JSON.parse(
    await fetchText(`${TRM_DATASET}?$limit=1&$order=vigenciadesde%20DESC`),
  );
  const row = rows?.[0];
  if (!row?.valor || !row?.vigenciadesde) {
    throw new Error("El dataset de TRM no devolvió valor y vigencia");
  }

  const value = Number(row.valor);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Valor de TRM inválido: ${row.valor}`);
  }

  return {
    value,
    validFrom: row.vigenciadesde.slice(0, 10),
    validTo: row.vigenciahasta ? row.vigenciahasta.slice(0, 10) : null,
    periodLabel: `Vigente desde ${row.vigenciadesde.slice(0, 10)}`,
    sourceUrl: TRM_PAGE,
  };
}

// ---------------------------------------------------------------------------
// 2. IPC (anexos del DANE)
// ---------------------------------------------------------------------------
async function fetchIpc() {
  const html = await fetchText(DANE_IPC_PAGE);
  const match = html.match(
    /\/files\/operaciones\/IPC\/([a-z]{3}\d{4})\/anex-IPC-Variacion-\1\.xlsx/,
  );
  if (!match) throw new Error("No se encontró el anexo de variaciones del IPC");

  const period = match[1];
  const variationUrl = `https://www.dane.gov.co/files/operaciones/IPC/${period}/anex-IPC-Variacion-${period}.xlsx`;
  const indicesUrl = `https://www.dane.gov.co/files/operaciones/IPC/${period}/anex-IPC-Indices-${period}.xlsx`;

  const tmpDir = path.join("storage", "tmp", "ipc");
  mkdirSync(tmpDir, { recursive: true });
  const variationPath = path.join(tmpDir, `variacion-${period}.xlsx`);
  const indicesPath = path.join(tmpDir, `indices-${period}.xlsx`);

  writeFileSync(variationPath, Buffer.from(await (await fetch(variationUrl)).arrayBuffer()));
  writeFileSync(indicesPath, Buffer.from(await (await fetch(indicesUrl)).arrayBuffer()));

  const parsed = spawnSync(
    PYTHON_BIN,
    [path.join("scripts", "parse-ipc.py"), variationPath, indicesPath],
    { encoding: "utf8" },
  );

  if (parsed.status !== 0) {
    fail(
      `No se pudo parsear el IPC con ${PYTHON_BIN}. ` +
        `Verifica que tenga openpyxl instalado (o usa PYTHON_BIN).\n${parsed.stderr ?? ""}`,
    );
  }

  const data = JSON.parse(parsed.stdout.trim());
  const month = String(data.month).padStart(2, "0");
  const validFrom = `${data.year}-${month}-01`;
  const periodLabel = `${data.monthName} ${data.year}`;

  return {
    monthly: {
      value: data.monthlyVariation,
      validFrom,
      periodLabel,
      sourceUrl: variationUrl,
      extra: { updated: data.updatedLabel, index: data.indexCurrent },
    },
    annual: {
      value: data.annualVariation,
      validFrom,
      periodLabel,
      sourceUrl: indicesUrl,
      extra: {
        indexCurrent: data.indexCurrent,
        indexPreviousYear: data.indexPreviousYear,
        note: "Variación anual calculada con los números índice oficiales del DANE",
      },
    },
    period,
    daneLabel: data.updatedLabel ?? null,
  };
}

// ---------------------------------------------------------------------------
// 2b. UVT: se toma del parámetro legal ya verificado (no de una fuente nueva)
// ---------------------------------------------------------------------------
async function fetchUvtFromLegalParameter() {
  const parameter = await prisma.legalParameter.findUnique({
    where: { key: "uvt" },
    include: {
      versions: {
        where: { status: "VERIFIED" },
        orderBy: { validFrom: "desc" },
        take: 1,
      },
    },
  });

  const version = parameter?.versions?.[0];
  if (!version || version.value === null) {
    log("UVT: sin versión verificada; se omite el indicador");
    return null;
  }

  const year = version.validFrom.getUTCFullYear();
  return {
    value: Number(version.value),
    validFrom: version.validFrom.toISOString().slice(0, 10),
    periodLabel: `UVT ${year}`,
    sourceUrl: version.sourceUrl,
  };
}

// ---------------------------------------------------------------------------
// 3. Escritura de indicadores
// ---------------------------------------------------------------------------
async function upsertValue({ indicatorKey, value, validFrom, periodLabel, sourceUrl, extra }) {
  const indicator = await prisma.economicIndicator.findUnique({
    where: { key: indicatorKey },
  });
  if (!indicator) throw new Error(`Indicador no sembrado: ${indicatorKey}`);

  const validFromDate = new Date(`${validFrom}T00:00:00.000Z`);
  const existing = await prisma.economicIndicatorValue.findUnique({
    where: {
      indicatorId_validFrom: { indicatorId: indicator.id, validFrom: validFromDate },
    },
  });

  if (dryRun) {
    log(
      `(dry-run) ${indicatorKey}: ${value} · ${periodLabel} · vigente ${validFrom} · ${existing ? "actualizaría" : "crearía"}`,
    );
    return { changed: !existing || Number(existing.value) !== Number(value) };
  }

  await prisma.economicIndicatorValue.upsert({
    where: {
      indicatorId_validFrom: { indicatorId: indicator.id, validFrom: validFromDate },
    },
    create: {
      indicatorId: indicator.id,
      value,
      periodLabel,
      validFrom: validFromDate,
      sourceUrl,
      verifiedAt: new Date(),
    },
    update: { value, periodLabel, sourceUrl, verifiedAt: new Date() },
  });

  log(
    `${indicatorKey}: ${value} · ${periodLabel} · vigente ${validFrom} · ${existing ? "actualizado" : "creado"}`,
  );
  if (extra?.note) log(`  ${extra.note}`);
  return { changed: !existing || Number(existing.value) !== Number(value) };
}

async function main() {
  log("consultando fuentes oficiales…");

  const [trm, ipc, uvt] = await Promise.all([
    fetchTrm(),
    fetchIpc(),
    fetchUvtFromLegalParameter(),
  ]);

  log(`TRM ${trm.value} (${trm.validFrom} → ${trm.validTo ?? "vigente"})`);
  log(
    `IPC ${ipc.monthly.periodLabel}: mensual ${ipc.monthly.value} % · anual ${ipc.annual.value} % (${ipc.daneLabel ?? "DANE"})`,
  );

  const results = [];
  results.push(
    await upsertValue({
      indicatorKey: "trm",
      value: trm.value,
      validFrom: trm.validFrom,
      periodLabel: trm.periodLabel,
      sourceUrl: trm.sourceUrl,
    }),
  );
  results.push(
    await upsertValue({
      indicatorKey: "ipc-mensual",
      value: ipc.monthly.value,
      validFrom: ipc.monthly.validFrom,
      periodLabel: ipc.monthly.periodLabel,
      sourceUrl: ipc.monthly.sourceUrl,
      extra: ipc.monthly.extra,
    }),
  );
  if (uvt) {
    results.push(
      await upsertValue({
        indicatorKey: "uvt",
        value: uvt.value,
        validFrom: uvt.validFrom,
        periodLabel: uvt.periodLabel,
        sourceUrl: uvt.sourceUrl,
      }),
    );
  }

  results.push(
    await upsertValue({
      indicatorKey: "ipc-anual",
      value: ipc.annual.value,
      validFrom: ipc.annual.validFrom,
      periodLabel: ipc.annual.periodLabel,
      sourceUrl: ipc.annual.sourceUrl,
      extra: ipc.annual.extra,
    }),
  );

  if (!dryRun) {
    await prisma.auditLog.create({
      data: {
        actorEmail: "job@calculaco.local",
        action: "system.indicators.update",
        resourceType: "EconomicIndicator",
        resourceId: "trm,ipc-mensual,ipc-anual",
        after: {
          trm: { value: trm.value, validFrom: trm.validFrom },
          ipc: {
            period: ipc.monthly.periodLabel,
            monthly: ipc.monthly.value,
            annual: ipc.annual.value,
          },
          sources: [trm.sourceUrl, ipc.monthly.sourceUrl, ipc.annual.sourceUrl],
        },
      },
    });
  }

  log(
    `listo: ${results.filter((item) => item.changed).length} indicadores nuevos/actualizados${dryRun ? " (simulación)" : ""}`,
  );
}

main()
  .catch((error) => {
    console.error(`\n[indicadores] ✖ ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
