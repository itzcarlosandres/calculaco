import "dotenv/config";

import { PrismaClient } from "@prisma/client";
import type { AIJobKind, CategoryKind, LegalParameterStatus, MenuLocation, ParamUnit, PageStatus, UserStatus } from "@prisma/client";

import { ALL_CALCULATORS } from "@/calculators/registry";
import { renderCalculatorContentHtml } from "@/lib/calculator-content";
import { hashPassword } from "@/lib/crypto";
import { estimateReadingTime, extractToc, sanitizeContentHtml } from "@/lib/sanitize";
import { ROLE_DEFINITIONS, ROLE_KEYS, type RoleKey } from "@/lib/permissions";
import { slugify } from "@/lib/utils";

import { adPlacements } from "./seed-data/ads";
import { articles } from "./seed-data/articles";
import { categories } from "./seed-data/categories";
import { indicators } from "./seed-data/indicators";
import { loadLegalParameterSeeds } from "./seed-data/legal-parameters";
import { menus } from "./seed-data/menus";
import { pages } from "./seed-data/pages";
import { prompts } from "./seed-data/prompts";
import { siteSettings } from "./seed-data/settings";
import type { SeedLegalParameter } from "./seed-data/types";

/**
 * Seed idempotente de CalculaCO.
 *
 * Se puede ejecutar múltiples veces: actualiza catálogo, parámetros, páginas,
 * menús y configuración sin duplicar registros ni sobrescribir contraseñas ya
 * establecidas. No crea métricas ficticias ni contenido inventado.
 */

const prisma = new PrismaClient();

const FEATURED_SLUGS = new Set([
  "liquidacion-laboral",
  "prima-de-servicios",
  "salario-neto",
  "horas-extras",
  "prestamos",
  "amortizacion",
  "iva",
  "uvt-a-pesos",
  "edad",
  "dias-habiles",
]);

function dateOnly(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
}

function log(message: string): void {
  console.log(`[seed] ${message}`);
}

async function seedPermissionsAndRoles(): Promise<void> {
  const { PERMISSIONS } = await import("@/lib/permissions");
  const permissionKeys = Object.keys(PERMISSIONS) as Array<keyof typeof PERMISSIONS>;

  for (const key of permissionKeys) {
    const meta = PERMISSIONS[key];
    await prisma.permission.upsert({
      where: { key },
      create: { key, group: meta.group, description: meta.label },
      update: { group: meta.group, description: meta.label },
    });
  }

  for (const roleKey of ROLE_KEYS) {
    const definition = ROLE_DEFINITIONS[roleKey];
    const role = await prisma.role.upsert({
      where: { key: roleKey },
      create: {
        key: roleKey,
        name: definition.name,
        description: definition.description,
        isSystem: true,
      },
      update: {
        name: definition.name,
        description: definition.description,
        isSystem: true,
      },
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });

    const permissions = await prisma.permission.findMany({
      where: { key: { in: definition.permissions } },
      select: { id: true },
    });

    if (permissions.length > 0) {
      await prisma.rolePermission.createMany({
        data: permissions.map((permission) => ({
          roleId: role.id,
          permissionId: permission.id,
        })),
        skipDuplicates: true,
      });
    }

    log(`rol ${roleKey}: ${permissions.length} permisos`);
  }
}

async function seedCategories(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();

  for (const category of categories) {
    const row = await prisma.category.upsert({
      where: { slug: category.slug },
      create: {
        slug: category.slug,
        name: category.name,
        description: category.description,
        icon: category.icon,
        color: category.color,
        kind: category.kind as CategoryKind,
        order: category.order,
        seoTitle: category.seoTitle,
        seoDescription: category.seoDescription,
      },
      update: {
        name: category.name,
        description: category.description,
        icon: category.icon,
        color: category.color,
        kind: category.kind as CategoryKind,
        order: category.order,
        seoTitle: category.seoTitle,
        seoDescription: category.seoDescription,
      },
    });
    ids.set(category.slug, row.id);
  }

  log(`categorías: ${ids.size}`);
  return ids;
}

async function seedCalculators(categoryIds: Map<string, string>): Promise<Map<string, string>> {
  const calculatorIds = new Map<string, string>();
  const orderByCategory = new Map<string, number>();

  for (const definition of ALL_CALCULATORS) {
    const categoryId = categoryIds.get(definition.category);
    if (!categoryId) {
      console.warn(
        `[seed] calculadora ${definition.slug}: categoría desconocida "${definition.category}"`,
      );
      continue;
    }

    const order = (orderByCategory.get(definition.category) ?? 0) + 1;
    orderByCategory.set(definition.category, order);

    const contentHtml = renderCalculatorContentHtml(definition);

    const row = await prisma.calculator.upsert({
      where: { slug: definition.slug },
      create: {
        slug: definition.slug,
        name: definition.name,
        categoryId,
        engineKey: definition.engineKey,
        shortDescription: definition.shortDescription,
        longDescription: definition.intro,
        icon: definition.icon,
        status: "PUBLISHED",
        featured: FEATURED_SLUGS.has(definition.slug),
        order,
        seoTitle: `${definition.name} | CalculaCO`,
        seoDescription: definition.shortDescription.slice(0, 160),
        contentHtml,
        lastReviewedAt: dateOnly(definition.lastReviewedAt),
        publishedAt: new Date(),
      },
      update: {
        name: definition.name,
        categoryId,
        engineKey: definition.engineKey,
        shortDescription: definition.shortDescription,
        longDescription: definition.intro,
        icon: definition.icon,
        order,
        seoTitle: `${definition.name} | CalculaCO`,
        seoDescription: definition.shortDescription.slice(0, 160),
        contentHtml,
        lastReviewedAt: dateOnly(definition.lastReviewedAt),
      },
    });

    calculatorIds.set(definition.slug, row.id);

    const versionCount = await prisma.calculatorVersion.count({
      where: { calculatorId: row.id },
    });
    if (versionCount === 0) {
      await prisma.calculatorVersion.create({
        data: {
          calculatorId: row.id,
          version: 1,
          snapshot: {
            slug: definition.slug,
            name: definition.name,
            engineKey: definition.engineKey,
            category: definition.category,
            origin: "seed",
          },
        },
      });
    }
  }

  // Relacionadas: se rehacen solo para los slugs válidos ya sembrados.
  await prisma.calculatorRelated.deleteMany({
    where: { sourceId: { in: [...calculatorIds.values()] } },
  });

  for (const definition of ALL_CALCULATORS) {
    const sourceId = calculatorIds.get(definition.slug);
    if (!sourceId) continue;

    const targets = definition.related
      .map((slug) => calculatorIds.get(slug))
      .filter((id): id is string => Boolean(id) && id !== sourceId);

    if (targets.length === 0) continue;

    await prisma.calculatorRelated.createMany({
      data: targets.map((targetId, index) => ({
        sourceId,
        targetId,
        order: index,
      })),
      skipDuplicates: true,
    });
  }

  log(`calculadoras: ${calculatorIds.size}`);
  return calculatorIds;
}

async function seedLegalParameters(seeds: SeedLegalParameter[]): Promise<void> {
  if (seeds.length === 0) {
    log("parámetros legales: sin datos verificados todavía (calculadoras dependientes bloqueadas)");
    return;
  }

  let versions = 0;

  for (const parameter of seeds) {
    const row = await prisma.legalParameter.upsert({
      where: { key: parameter.key },
      create: {
        key: parameter.key,
        label: parameter.label,
        description: parameter.description ?? null,
        unit: parameter.unit as ParamUnit,
        category: parameter.category,
        sortOrder: parameter.sortOrder,
        isActive: true,
      },
      update: {
        label: parameter.label,
        description: parameter.description ?? null,
        unit: parameter.unit as ParamUnit,
        category: parameter.category,
        sortOrder: parameter.sortOrder,
        isActive: true,
      },
    });

    for (const version of parameter.versions) {
      await prisma.legalParameterVersion.upsert({
        where: {
          parameterId_validFrom: {
            parameterId: row.id,
            validFrom: dateOnly(version.validFrom),
          },
        },
        create: {
          parameterId: row.id,
          value: version.value,
          textValue: version.textValue ?? null,
          status: version.status as LegalParameterStatus,
          validFrom: dateOnly(version.validFrom),
          validTo: version.validTo ? dateOnly(version.validTo) : null,
          sourceName: version.sourceName ?? null,
          sourceUrl: version.sourceUrl ?? null,
          normativeRef: version.normativeRef ?? null,
          verifiedAt: version.verifiedAt ? dateOnly(version.verifiedAt) : null,
          changeNote: version.changeNote ?? null,
        },
        update: {
          value: version.value,
          textValue: version.textValue ?? null,
          status: version.status as LegalParameterStatus,
          validTo: version.validTo ? dateOnly(version.validTo) : null,
          sourceName: version.sourceName ?? null,
          sourceUrl: version.sourceUrl ?? null,
          normativeRef: version.normativeRef ?? null,
          verifiedAt: version.verifiedAt ? dateOnly(version.verifiedAt) : null,
          changeNote: version.changeNote ?? null,
        },
      });
      versions += 1;
    }
  }

  log(`parámetros legales: ${seeds.length} claves / ${versions} versiones`);
}

async function seedIndicators(): Promise<void> {
  for (const indicator of indicators) {
    await prisma.economicIndicator.upsert({
      where: { key: indicator.key },
      create: {
        key: indicator.key,
        name: indicator.name,
        unit: indicator.unit,
        description: indicator.description,
        sourceName: indicator.sourceName,
        sourceUrl: indicator.sourceUrl,
        sortOrder: indicator.sortOrder,
      },
      update: {
        name: indicator.name,
        unit: indicator.unit,
        description: indicator.description,
        sourceName: indicator.sourceName,
        sourceUrl: indicator.sourceUrl,
        sortOrder: indicator.sortOrder,
      },
    });
  }
  log(`indicadores económicos: ${indicators.length} definiciones (sin valores verificados)`);
}

async function seedPages(): Promise<void> {
  for (const page of pages) {
    await prisma.page.upsert({
      where: { slug: page.slug },
      create: {
        slug: page.slug,
        title: page.title,
        contentHtml: sanitizeContentHtml(page.contentHtml),
        status: page.status as PageStatus,
        isSystem: page.isSystem,
        seoTitle: page.seoTitle,
        seoDescription: page.seoDescription,
        publishedAt: page.status === "PUBLISHED" ? new Date() : null,
      },
      update: {
        title: page.title,
        contentHtml: sanitizeContentHtml(page.contentHtml),
        status: page.status as PageStatus,
        isSystem: page.isSystem,
        seoTitle: page.seoTitle,
        seoDescription: page.seoDescription,
      },
    });
  }
  log(`páginas: ${pages.length}`);
}

async function seedMenus(): Promise<void> {
  for (const menu of menus) {
    const row = await prisma.menu.upsert({
      where: { key: menu.key },
      create: {
        key: menu.key,
        name: menu.name,
        location: menu.location as MenuLocation,
      },
      update: {
        name: menu.name,
        location: menu.location as MenuLocation,
        isActive: true,
      },
    });

    await prisma.menuItem.deleteMany({ where: { menuId: row.id } });

    await prisma.menuItem.createMany({
      data: menu.items.map((item, index) => ({
        menuId: row.id,
        label: item.label,
        url: item.url,
        icon: item.icon ?? null,
        order: index,
        isActive: true,
        openInNewTab: item.openInNewTab ?? false,
      })),
    });
  }
  log(`menús: ${menus.length}`);
}

async function seedSettings(): Promise<void> {
  for (const setting of siteSettings) {
    await prisma.siteSetting.upsert({
      where: { key: setting.key },
      create: {
        key: setting.key,
        value: setting.value as never,
        description: setting.description,
      },
      update: {
        description: setting.description,
      },
    });
  }

  await prisma.sEOSetting.upsert({
    where: { scope: "/" },
    create: {
      scope: "/",
      title: "CalculaCO — Calculadoras gratuitas para Colombia",
      description:
        "Calcula tu salario, prestaciones sociales, impuestos, créditos y mucho más con nuestras herramientas gratuitas para Colombia.",
      priority: 1.0,
      changeFrequency: "weekly",
    },
    update: {
      title: "CalculaCO — Calculadoras gratuitas para Colombia",
      description:
        "Calcula tu salario, prestaciones sociales, impuestos, créditos y mucho más con nuestras herramientas gratuitas para Colombia.",
      priority: 1.0,
      changeFrequency: "weekly",
    },
  });

  log(`configuración: ${siteSettings.length} claves`);
}

async function seedAds(): Promise<void> {
  for (const placement of adPlacements) {
    await prisma.adPlacement.upsert({
      where: { key: placement.key },
      create: {
        key: placement.key,
        name: placement.name,
        position: placement.position,
        format: placement.format,
        isActive: false,
        showOnHome: placement.showOnHome,
        showOnCalculators: placement.showOnCalculators,
        showOnArticles: placement.showOnArticles,
      },
      update: {
        name: placement.name,
        position: placement.position,
        format: placement.format,
        showOnHome: placement.showOnHome,
        showOnCalculators: placement.showOnCalculators,
        showOnArticles: placement.showOnArticles,
      },
    });
  }
  log(`publicidad: ${adPlacements.length} ubicaciones (desactivadas)`);
}

async function seedAi(): Promise<void> {
  await prisma.aIProvider.upsert({
    where: { key: "deepseek" },
    create: {
      key: "deepseek",
      name: "DeepSeek",
      baseUrl: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
      maxTokens: 2048,
      timeoutMs: 60000,
      maxRetries: 2,
      isEnabled: false,
    },
    update: {
      baseUrl: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
    },
  });

  for (const prompt of prompts) {
    await prisma.aIPrompt.upsert({
      where: { key: prompt.key },
      create: {
        key: prompt.key,
        name: prompt.name,
        description: prompt.description,
        kind: prompt.kind as AIJobKind,
        systemPrompt: prompt.systemPrompt,
        userTemplate: prompt.userTemplate,
        expectedFormat: prompt.expectedFormat,
        isActive: true,
      },
      update: {
        name: prompt.name,
        description: prompt.description,
        kind: prompt.kind as AIJobKind,
        systemPrompt: prompt.systemPrompt,
        userTemplate: prompt.userTemplate,
        expectedFormat: prompt.expectedFormat,
      },
    });
  }

  log(`IA: proveedor deepseek (sin API key) y ${prompts.length} plantillas`);
}

async function ensureUser(options: {
  email: string;
  password: string;
  name: string;
  roles: RoleKey[];
}): Promise<string> {
  const existing = await prisma.user.findUnique({ where: { email: options.email } });
  let userId: string;

  if (existing) {
    userId = existing.id;
    await prisma.user.update({
      where: { id: existing.id },
      data: { name: options.name, status: "ACTIVE" as UserStatus },
    });
    log(`usuario existente: ${options.email} (contraseña no modificada)`);
  } else {
    const created = await prisma.user.create({
      data: {
        email: options.email,
        name: options.name,
        passwordHash: await hashPassword(options.password),
        emailVerified: new Date(),
        status: "ACTIVE" as UserStatus,
      },
    });
    userId = created.id;
    log(`usuario creado: ${options.email}`);
  }

  for (const roleKey of options.roles) {
    const role = await prisma.role.findUnique({ where: { key: roleKey } });
    if (!role) continue;
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      create: { userId, roleId: role.id },
      update: {},
    });
  }

  return userId;
}

async function seedUsers(): Promise<string | null> {
  let primaryUserId: string | null = null;

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (adminEmail && adminPassword) {
    if (adminPassword.length < 12) {
      throw new Error("ADMIN_PASSWORD debe tener al menos 12 caracteres");
    }
    primaryUserId = await ensureUser({
      email: adminEmail,
      password: adminPassword,
      name: process.env.ADMIN_NAME ?? "Superadministrador",
      roles: ["SUPERADMIN"],
    });
  } else {
    log("sin ADMIN_EMAIL/ADMIN_PASSWORD: no se crea superadministrador en el seed");
  }

  if (process.env.SEED_TEST_ADMIN === "true" && process.env.NODE_ENV !== "production") {
    const testEmail = process.env.TEST_ADMIN_EMAIL ?? "editor.tests@calculaco.local";
    const testPassword = process.env.TEST_ADMIN_PASSWORD ?? "Editor-Tests-2026!";
    const editorId = await ensureUser({
      email: testEmail,
      password: testPassword,
      name: "Editor de pruebas",
      roles: ["EDITOR"],
    });
    primaryUserId = primaryUserId ?? editorId;
  }

  return primaryUserId;
}

async function seedArticles(authorId: string | null): Promise<void> {
  if (!authorId) {
    log("artículos: omitidos (no hay autor disponible)");
    return;
  }

  const categoryRows = await prisma.category.findMany({ where: { kind: "BLOG" } });
  const categoryBySlug = new Map(categoryRows.map((row) => [row.slug, row.id]));
  const calculatorRows = await prisma.calculator.findMany({ select: { id: true, slug: true } });
  const calculatorBySlug = new Map(calculatorRows.map((row) => [row.slug, row.id]));

  for (const article of articles) {
    const contentHtml = sanitizeContentHtml(article.contentHtml);
    const categoryId = categoryBySlug.get(article.categorySlug) ?? null;

    const row = await prisma.article.upsert({
      where: { slug: article.slug },
      create: {
        slug: article.slug,
        title: article.title,
        excerpt: article.excerpt,
        contentHtml,
        contentJson: { type: "doc", source: "seed", format: "html" },
        status: "PUBLISHED",
        categoryId,
        authorId,
        readingTimeMin: estimateReadingTime(contentHtml),
        toc: extractToc(contentHtml),
        seoTitle: article.seoTitle,
        seoDescription: article.seoDescription,
        publishedAt: new Date(),
      },
      update: {
        title: article.title,
        excerpt: article.excerpt,
        contentHtml,
        contentJson: { type: "doc", source: "seed", format: "html" },
        categoryId,
        readingTimeMin: estimateReadingTime(contentHtml),
        toc: extractToc(contentHtml),
        seoTitle: article.seoTitle,
        seoDescription: article.seoDescription,
      },
    });

    const revisions = await prisma.articleRevision.count({
      where: { articleId: row.id },
    });
    if (revisions === 0) {
      await prisma.articleRevision.create({
        data: {
          articleId: row.id,
          version: 1,
          title: article.title,
          excerpt: article.excerpt,
          contentHtml,
          contentJson: { type: "doc", source: "seed", format: "html" },
          status: "PUBLISHED",
          changedBy: authorId,
          changeNote: "Publicación inicial sembrada",
        },
      });
    }

    for (const tagName of article.tags) {
      const tagSlug = slugify(tagName);
      const tag = await prisma.tag.upsert({
        where: { slug: tagSlug },
        create: { slug: tagSlug, name: tagName },
        update: { name: tagName },
      });
      await prisma.articleTag.upsert({
        where: { articleId_tagId: { articleId: row.id, tagId: tag.id } },
        create: { articleId: row.id, tagId: tag.id },
        update: {},
      });
    }

    for (const [index, slug] of article.relatedCalculatorSlugs.entries()) {
      const calculatorId = calculatorBySlug.get(slug);
      if (!calculatorId) continue;
      await prisma.articleCalculator.upsert({
        where: {
          articleId_calculatorId: { articleId: row.id, calculatorId },
        },
        create: { articleId: row.id, calculatorId, order: index },
        update: { order: index },
      });
    }
  }

  log(`artículos: ${articles.length}`);
}

async function seedAudit(
  userId: string | null,
  seeds: SeedLegalParameter[],
): Promise<void> {
  const existing = await prisma.auditLog.findFirst({
    where: { action: "SYSTEM_SEED" },
  });
  if (existing) return;

  await prisma.auditLog.create({
    data: {
      actorId: userId,
      actorEmail: "seed@calculaco.local",
      action: "SYSTEM_SEED",
      resourceType: "System",
      resourceId: "seed",
      after: {
        calculators: ALL_CALCULATORS.length,
        categories: categories.length,
        pages: pages.length,
        legalParameters: seeds.length,
        legalParametersVerified: seeds.filter((parameter) =>
          parameter.versions.some((version) => version.status === "VERIFIED"),
        ).length,
      },
    },
  });
}

async function main(): Promise<void> {
  log("iniciando seed de CalculaCO");

  const legalSeeds = await loadLegalParameterSeeds();

  await seedPermissionsAndRoles();
  const categoryIds = await seedCategories();
  await seedCalculators(categoryIds);
  await seedLegalParameters(legalSeeds);
  await seedIndicators();
  await seedPages();
  await seedMenus();
  await seedSettings();
  await seedAds();
  await seedAi();
  const userId = await seedUsers();
  await seedArticles(userId);
  await seedAudit(userId, legalSeeds);

  const counts = {
    usuarios: await prisma.user.count(),
    calculadoras: await prisma.calculator.count(),
    articulos: await prisma.article.count(),
    paginas: await prisma.page.count(),
    parametros: await prisma.legalParameter.count(),
    versionesParametro: await prisma.legalParameterVersion.count(),
  };

  log(`resumen: ${JSON.stringify(counts)}`);
  log("seed finalizado");
}

main()
  .catch((error) => {
    console.error("[seed] error:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
