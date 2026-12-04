"use client";

import {
  Activity,
  ArrowRightLeft,
  Calculator,
  ChartColumn,
  ClipboardList,
  DatabaseBackup,
  FileText,
  FolderTree,
  Gauge,
  Images,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  MessageSquare,
  Newspaper,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import type { AdminNavIcon } from "@/features/admin/nav";

/**
 * Iconos del sidebar del panel. Se importan de forma explícita (nunca
 * `import * as icons`) para que Turbopack no arrastre cientos de iconos.
 */
const ICONS: Record<AdminNavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  calculators: Calculator,
  categories: FolderTree,
  "legal-parameters": ClipboardList,
  indicators: ChartColumn,
  articles: Newspaper,
  pages: FileText,
  media: Images,
  menus: ListChecks,
  comments: MessageSquare,
  "ai-studio": Sparkles,
  "ai-queue": Activity,
  seo: Search,
  ads: Megaphone,
  redirects: ArrowRightLeft,
  analytics: Gauge,
  users: Users,
  roles: ShieldCheck,
  backups: DatabaseBackup,
  audit: ScrollText,
  settings: Settings,
};

export function AdminNavIconView({
  name,
  className,
}: {
  name: AdminNavIcon;
  className?: string;
}) {
  const Icon = ICONS[name] ?? Wrench;
  return <Icon aria-hidden="true" className={className} />;
}
