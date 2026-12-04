import { Badge } from "@/components/ui/badge";
import type { BadgeTone } from "@/features/admin/format";

/** Insignia de estado con el tono definido por `features/admin/format`. */
export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: BadgeTone;
}) {
  return <Badge variant={tone}>{label}</Badge>;
}
