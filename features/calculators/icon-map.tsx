import {
  Activity,
  BadgePercent,
  Banknote,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  Calculator,
  CalendarDays,
  ChartLine,
  CircleDollarSign,
  Clock,
  Coins,
  CreditCard,
  Database,
  FileText,
  HandCoins,
  Landmark,
  Percent,
  PiggyBank,
  Receipt,
  Scale,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

/**
 * Mapa explícito de iconos usado por las calculadoras.
 *
 * Se evita `import * as icons from "lucide-react"` porque impediría el
 * tree-shaking y enviaría cientos de iconos al cliente.
 */

const ICON_MAP: Record<string, LucideIcon> = {
  Activity,
  BadgePercent,
  Banknote,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  Calculator,
  CalendarDays,
  ChartLine,
  CircleDollarSign,
  Clock,
  Coins,
  CreditCard,
  Database,
  FileText,
  HandCoins,
  Landmark,
  Percent,
  PiggyBank,
  Receipt,
  Scale,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Wrench,
};

export type CalculatorIconProps = {
  name: string | null | undefined;
  className?: string;
  "aria-hidden"?: boolean;
};

export function CalculatorIcon({
  name,
  className,
  "aria-hidden": ariaHidden = true,
}: CalculatorIconProps) {
  const Icon = (name ? ICON_MAP[name] : undefined) ?? Calculator;
  return <Icon className={className} aria-hidden={ariaHidden} />;
}

export { ICON_MAP as CALCULATOR_ICONS };
