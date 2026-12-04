import "dotenv/config";

import { z } from "zod";

import { evaluatePasswordPolicy } from "@/lib/auth/password-policy";
import { hashPassword } from "@/lib/crypto";
import { disconnectPrisma, prisma } from "@/lib/db";

/**
 * Crea el primer SUPERADMIN de CalculaCO de forma segura.
 *
 * - Datos por entorno (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`) o por
 *   argumentos (`--email`, `--password`, `--name`).
 * - Valida correo y política de contraseña (12–128 caracteres, distinta del
 *   correo) antes de tocar la base de datos.
 * - Falla si faltan datos o si ya existe un usuario con ese correo; nunca
 *   modifica a un usuario existente.
 * - Hashea con bcrypt (12 rondas) mediante `lib/crypto.ts` y asigna el rol
 *   SUPERADMIN. La contraseña nunca se imprime ni se registra.
 *
 * Uso:
 *   pnpm admin:create
 *   pnpm admin:create --email admin@dominio.co --password 'una-clave-larga...'
 */

type CliOptions = {
  help: boolean;
  email?: string;
  password?: string;
  name?: string;
};

const emailSchema = z
  .string()
  .trim()
  .email("El correo electrónico no es válido");

const NAME_MAX_LENGTH = 120;

function printUsage(): void {
  console.log(
    [
      "Crea el primer superadministrador de CalculaCO.",
      "",
      "Uso: pnpm admin:create [opciones]",
      "",
      "Opciones:",
      "  --email <correo>      Correo del superadministrador (o ADMIN_EMAIL).",
      "  --password <clave>    Contraseña (o ADMIN_PASSWORD). Mínimo 12 caracteres.",
      "  --name <nombre>       Nombre visible (o ADMIN_NAME).",
      "  -h, --help            Muestra esta ayuda.",
      "",
      "Recomendado en producción: define ADMIN_EMAIL y ADMIN_PASSWORD en el",
      "entorno en lugar de pasarlos por la línea de comandos.",
    ].join("\n"),
  );
}

function splitOption(token: string): { name: string; inline?: string } {
  const separator = token.indexOf("=");
  return separator === -1
    ? { name: token }
    : { name: token.slice(0, separator), inline: token.slice(separator + 1) };
}

function readValue(
  argv: readonly string[],
  index: number,
  inline: string | undefined,
  flag: string,
): { value: string; nextIndex: number } {
  if (inline !== undefined) {
    return { value: inline, nextIndex: index };
  }
  const next = argv[index + 1];
  if (next === undefined || next.startsWith("--")) {
    throw new Error(`Falta el valor de ${flag}`);
  }
  return { value: next, nextIndex: index + 1 };
}

function parseArgs(argv: readonly string[]): CliOptions {
  const parsed: CliOptions = { help: false };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? "";
    const { name, inline } = splitOption(token);

    switch (name) {
      case "--help":
      case "-h":
        parsed.help = true;
        break;
      case "--email": {
        const option = readValue(argv, index, inline, "--email");
        parsed.email = option.value;
        index = option.nextIndex;
        break;
      }
      case "--password": {
        const option = readValue(argv, index, inline, "--password");
        parsed.password = option.value;
        index = option.nextIndex;
        break;
      }
      case "--name": {
        const option = readValue(argv, index, inline, "--name");
        parsed.name = option.value;
        index = option.nextIndex;
        break;
      }
      default:
        throw new Error(`Argumento no reconocido: ${token}`);
    }
  }

  return parsed;
}

function fail(message: string): void {
  console.error(`[admin:create] ${message}`);
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    printUsage();
    return;
  }

  const email = (options.email ?? process.env.ADMIN_EMAIL ?? "").trim();
  const password = options.password ?? process.env.ADMIN_PASSWORD ?? "";
  const name = (options.name ?? process.env.ADMIN_NAME ?? "Superadministrador").trim();

  const missing: string[] = [];
  if (!email) missing.push("ADMIN_EMAIL o --email");
  if (!password) missing.push("ADMIN_PASSWORD o --password");

  if (missing.length > 0) {
    fail(`Faltan datos obligatorios: ${missing.join(", ")}.`);
    console.error(
      "[admin:create] No se crea ningún usuario por defecto: define los datos y vuelve a intentarlo.",
    );
    printUsage();
    process.exitCode = 2;
    return;
  }

  if (options.password !== undefined) {
    console.warn(
      "[admin:create] Aviso: --password queda visible en el historial del shell " +
        "y en la lista de procesos. En producción usa ADMIN_PASSWORD.",
    );
  }

  const emailResult = emailSchema.safeParse(email);
  if (!emailResult.success) {
    fail(emailResult.error.issues[0]?.message ?? "Correo electrónico no válido");
    process.exitCode = 2;
    return;
  }
  const normalizedEmail = emailResult.data.toLowerCase();

  if (name.length === 0) {
    fail("El nombre no puede estar vacío (usa --name o ADMIN_NAME).");
    process.exitCode = 2;
    return;
  }
  if (name.length > NAME_MAX_LENGTH) {
    fail(`El nombre no puede superar los ${NAME_MAX_LENGTH} caracteres.`);
    process.exitCode = 2;
    return;
  }

  const policy = evaluatePasswordPolicy(password, normalizedEmail);
  if (!policy.ok) {
    fail("La contraseña no cumple la política:");
    for (const issue of policy.issues) {
      console.error(`  - ${issue}`);
    }
    process.exitCode = 2;
    return;
  }

  // El rol se verifica antes de crear el usuario para no dejar cuentas a medias.
  const role = await prisma.role.findUnique({ where: { key: "SUPERADMIN" } });
  if (!role) {
    fail(
      "No existe el rol SUPERADMIN en la base de datos. Ejecuta `pnpm db:seed` " +
        "para crear los roles y permisos del sistema antes de continuar.",
    );
    return;
  }

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing) {
    fail(
      `Ya existe un usuario con el correo ${normalizedEmail} (id ${existing.id}). ` +
        "No se modifica: usa el panel de usuarios o la recuperación de contraseña.",
    );
    return;
  }

  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: {
      email: normalizedEmail,
      name,
      passwordHash,
      emailVerified: new Date(),
      status: "ACTIVE",
    },
    select: { id: true, email: true, name: true },
  });

  await prisma.userRole.create({
    data: { userId: user.id, roleId: role.id },
  });

  try {
    await prisma.auditLog.create({
      data: {
        actorEmail: "system:create-admin",
        action: "user.create.superadmin",
        resourceType: "User",
        resourceId: user.id,
        after: { email: user.email, role: "SUPERADMIN" },
      },
    });
  } catch (auditError) {
    console.warn(
      `[admin:create] Aviso: no fue posible registrar la auditoría: ${String(auditError)}`,
    );
  }

  console.log("[admin:create] Superadministrador creado correctamente.");
  console.log(`  id:       ${user.id}`);
  console.log(`  correo:   ${user.email}`);
  console.log(`  nombre:   ${user.name}`);
  console.log(`  rol:      SUPERADMIN (${role.name})`);
  console.log("  contraseña: [no se muestra ni se registra]");
  console.log(
    "[admin:create] Guarda la contraseña en un gestor de secretos y elimínala del entorno.",
  );
}

main()
  .catch((error) => {
    console.error(
      `[admin:create] ERROR: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
