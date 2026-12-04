import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  FileSearch,
  LockKeyhole,
  Sparkles,
} from "lucide-react";

/**
 * Contenido editorial fijo de la portada.
 *
 * No son cifras ni promesas: son descripciones del funcionamiento real del
 * sitio, redactadas a partir de las páginas administrables sembradas
 * (`/paginas/sobre-nosotros`, `/paginas/metodologia-de-calculo`,
 * `/paginas/privacidad`) y del propio código. Cuando exista un modelo de FAQ en
 * base de datos, este contenido se moverá al CMS.
 */

export const homeFaqs: Array<{ question: string; answer: string }> = [
  {
    question: "¿CalculaCO es gratuito?",
    answer:
      "Sí. Las calculadoras y las guías son de acceso libre y no requieren registro. El sitio puede financiarse con publicidad claramente identificada, que nunca interviene en las fórmulas ni en el contenido editorial.",
  },
  {
    question: "¿De dónde salen los parámetros legales que usan las calculadoras?",
    answer:
      "Cada parámetro (salario mínimo, auxilio de transporte, UVT, recargos, aportes) registra su fuente oficial, su referencia normativa y su fecha de verificación. Si un valor obligatorio no está confirmado, la calculadora bloquea el resultado en lugar de estimar una cifra.",
  },
  {
    question: "¿Se guardan los datos que escribo en una calculadora?",
    answer:
      "No. Los salarios, deudas e ingresos que escribes se procesan para generar el resultado y no se almacenan, ni se envían a proveedores de inteligencia artificial o plataformas analíticas.",
  },
  {
    question: "¿Cómo reporto un error o sugiero una calculadora?",
    answer:
      "Desde la página de contacto puedes reportar un error de cálculo, solicitar una corrección o proponer una herramienta. Los reportes de errores de cálculo tienen prioridad y se revisan según la política de correcciones.",
  },
];

export type HomeBenefit = {
  title: string;
  description: string;
  icon: LucideIcon;
};

export const homeBenefits: HomeBenefit[] = [
  {
    title: "Fórmulas deterministas",
    description:
      "Cada herramienta ejecuta una función verificable: con las mismas entradas y los mismos parámetros, el resultado es siempre el mismo. La IA nunca calcula.",
    icon: BadgeCheck,
  },
  {
    title: "Fuentes verificadas",
    description:
      "Los parámetros legales se publican con fuente oficial, referencia normativa y fecha de verificación. Lo que no está confirmado queda bloqueado y visible.",
    icon: FileSearch,
  },
  {
    title: "Privacidad por diseño",
    description:
      "Los datos de tus cálculos no se almacenan ni viajan a plataformas de terceros. Solo se registran métricas agregadas de uso.",
    icon: LockKeyhole,
  },
  {
    title: "Gratis y sin registro",
    description:
      "No necesitas cuenta para calcular. Cada resultado incluye su desglose, las notas metodológicas y las fuentes aplicables.",
    icon: Sparkles,
  },
];
