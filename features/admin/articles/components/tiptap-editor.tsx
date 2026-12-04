"use client";

import * as React from "react";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Undo2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Editor de contenido (Tiptap 3).
 *
 * Se carga con `next/dynamic` y `ssr: false` desde `rich-text-editor.tsx`: el
 * editor manipula el DOM y no debe renderizarse en el servidor. El resultado se
 * entrega como HTML y el servicio lo sanitiza con `sanitizeContentHtml` antes de
 * guardarlo; aun así, el editor no permite insertar HTML arbitrario.
 *
 * Barra de herramientas: negrita, cursiva, H2, H3, listas, cita, enlace, imagen,
 * deshacer y rehacer. Todos los botones hacen algo real.
 */

export type TiptapEditorProps = {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  describedBy?: string;
  invalid?: boolean;
  placeholder?: string;
};

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onAction,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onAction: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      size="icon"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onAction}
      className={cn("size-9 min-h-9", active && "ring-1 ring-border-strong/40")}
    >
      {children}
    </Button>
  );
}

export function TiptapEditor({
  id,
  value,
  onChange,
  disabled = false,
  describedBy,
  invalid = false,
  placeholder = "Escribe el contenido. Usa los subtítulos para estructurarlo.",
}: TiptapEditorProps) {
  const [, forceRender] = React.useReducer((tick: number) => tick + 1, 0);

  const [linkOpen, setLinkOpen] = React.useState(false);
  const [linkHref, setLinkHref] = React.useState("");
  const [imageOpen, setImageOpen] = React.useState(false);
  const [imageSrc, setImageSrc] = React.useState("");
  const [imageAlt, setImageAlt] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        // El enlace se configura aparte para controlar sus atributos.
        link: false,
        codeBlock: false,
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: "noopener noreferrer nofollow",
          target: "_blank",
        },
      }),
      Image.configure({ inline: false, allowBase64: false }),
      Placeholder.configure({ placeholder }),
    ],
    content: value || "",
    editorProps: {
      attributes: {
        ...(id ? { id } : {}),
        "aria-label": "Editor de contenido",
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        ...(invalid ? { "aria-invalid": "true" } : {}),
        class:
          "prose-editor min-h-64 w-full rounded-b-md bg-card px-3 py-3 text-body text-foreground outline-none",
      },
    },
    onUpdate: ({ editor: instance }) => {
      onChange(instance.getHTML());
    },
    onTransaction: () => {
      forceRender();
    },
  });

  React.useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  if (!editor) {
    return (
      <div className="rounded-md border border-input bg-card px-3 py-6 text-small text-muted-foreground">
        Cargando editor…
      </div>
    );
  }

  const applyLink = () => {
    const href = linkHref.trim();
    if (href === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkOpen(false);
      return;
    }
    if (!/^(https?:\/\/|\/|mailto:|tel:)/i.test(href)) {
      setMessage(
        "El enlace debe iniciar con https://, http://, /, mailto: o tel:.",
      );
      return;
    }
    setMessage(null);
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLinkOpen(false);
    setLinkHref("");
  };

  const applyImage = () => {
    const src = imageSrc.trim();
    const alt = imageAlt.trim();
    if (src === "") {
      setMessage("Pega la URL de la imagen (por ejemplo /api/media/2026/12/foto.webp).");
      return;
    }
    if (alt === "") {
      setMessage(
        "La imagen necesita texto alternativo: describe qué muestra.",
      );
      return;
    }
    if (!/^(https?:\/\/|\/)/i.test(src)) {
      setMessage("La imagen debe ser una URL http(s) o una ruta interna (/api/media/…).");
      return;
    }
    setMessage(null);
    editor.chain().focus().setImage({ src, alt }).run();
    setImageOpen(false);
    setImageSrc("");
    setImageAlt("");
  };

  return (
    <div
      className={cn(
        "rounded-md border border-input bg-card shadow-soft",
        invalid && "border-destructive ring-2 ring-destructive/25",
        disabled && "opacity-70",
      )}
    >
      <div
        role="toolbar"
        aria-label="Formato de contenido"
        aria-controls={id}
        className="flex flex-wrap items-center gap-0.5 border-b border-border px-1.5 py-1"
      >
        <ToolbarButton
          label="Negrita"
          active={editor.isActive("bold")}
          onAction={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Cursiva"
          active={editor.isActive("italic")}
          onAction={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Subtítulo H2"
          active={editor.isActive("heading", { level: 2 })}
          onAction={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Subtítulo H3"
          active={editor.isActive("heading", { level: 3 })}
          onAction={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Lista con viñetas"
          active={editor.isActive("bulletList")}
          onAction={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Lista numerada"
          active={editor.isActive("orderedList")}
          onAction={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Cita"
          active={editor.isActive("blockquote")}
          onAction={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Enlace"
          active={editor.isActive("link")}
          onAction={() => {
            setMessage(null);
            setLinkHref(
              typeof editor.getAttributes("link").href === "string"
                ? (editor.getAttributes("link").href as string)
                : "",
            );
            setLinkOpen((open) => !open);
            setImageOpen(false);
          }}
        >
          <Link2 aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Imagen"
          onAction={() => {
            setMessage(null);
            setImageOpen((open) => !open);
            setLinkOpen(false);
          }}
        >
          <ImageIcon aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />
        <ToolbarButton
          label="Deshacer"
          disabled={!editor.can().chain().focus().undo().run()}
          onAction={() => editor.chain().focus().undo().run()}
        >
          <Undo2 aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Rehacer"
          disabled={!editor.can().chain().focus().redo().run()}
          onAction={() => editor.chain().focus().redo().run()}
        >
          <Redo2 aria-hidden="true" className="size-4" />
        </ToolbarButton>
      </div>

      {linkOpen ? (
        <div className="flex flex-wrap items-end gap-2 border-b border-border bg-muted/40 px-3 py-2">
          <div className="grid flex-1 gap-1">
            <label
              htmlFor={`${id ?? "editor"}-link`}
              className="text-caption font-medium text-muted-foreground"
            >
              URL del enlace
            </label>
            <Input
              id={`${id ?? "editor"}-link`}
              value={linkHref}
              onChange={(event) => setLinkHref(event.target.value)}
              placeholder="https://… o /blog"
              className="h-9"
            />
          </div>
          <Button type="button" size="sm" onClick={applyLink}>
            Aplicar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              setLinkOpen(false);
            }}
          >
            Quitar
          </Button>
        </div>
      ) : null}

      {imageOpen ? (
        <div className="grid gap-2 border-b border-border bg-muted/40 px-3 py-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="grid gap-1">
            <label
              htmlFor={`${id ?? "editor"}-image-src`}
              className="text-caption font-medium text-muted-foreground"
            >
              URL de la imagen
            </label>
            <Input
              id={`${id ?? "editor"}-image-src`}
              value={imageSrc}
              onChange={(event) => setImageSrc(event.target.value)}
              placeholder="/api/media/2026/12/foto.webp"
              className="h-9"
            />
          </div>
          <div className="grid gap-1">
            <label
              htmlFor={`${id ?? "editor"}-image-alt`}
              className="text-caption font-medium text-muted-foreground"
            >
              Texto alternativo (obligatorio)
            </label>
            <Input
              id={`${id ?? "editor"}-image-alt`}
              value={imageAlt}
              onChange={(event) => setImageAlt(event.target.value)}
              placeholder="Describe la imagen"
              className="h-9"
            />
          </div>
          <Button type="button" size="sm" onClick={applyImage}>
            Insertar
          </Button>
        </div>
      ) : null}

      {message ? (
        <p role="alert" className="border-b border-border bg-warning-soft px-3 py-2 text-small text-warning-soft-foreground">
          {message}
        </p>
      ) : null}

      <EditorContent editor={editor} />
    </div>
  );
}
