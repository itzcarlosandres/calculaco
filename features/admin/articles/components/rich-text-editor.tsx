"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";

/**
 * Carga diferida del editor de contenido.
 *
 * `next/dynamic` con `ssr: false` garantiza que Tiptap (que manipula el DOM) no
 * se ejecute en el servidor: el panel renderiza primero el formulario y el
 * editor se hidrata en el navegador. El esqueleto evita saltos de layout.
 */
const TiptapEditor = dynamic(
  () => import("@/features/admin/articles/components/tiptap-editor").then(
    (module) => module.TiptapEditor,
  ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="grid gap-2 rounded-md border border-input bg-card p-3"
      >
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-32 w-full" />
      </div>
    ),
  },
);

export type RichTextEditorProps = {
  id: string;
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  describedBy?: string;
  invalid?: boolean;
  placeholder?: string;
};

export function RichTextEditor(props: RichTextEditorProps) {
  return <TiptapEditor {...props} />;
}
