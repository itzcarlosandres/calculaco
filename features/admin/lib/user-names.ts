import { prisma } from "@/lib/db";

/** Nombres de usuario por id, para mostrar autoría en listados y versiones. */
export async function getUserNameMap(
  ids: ReadonlyArray<string | null | undefined>,
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();

  const rows = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, name: true, email: true },
  });

  return new Map(rows.map((row) => [row.id, row.name || row.email]));
}
