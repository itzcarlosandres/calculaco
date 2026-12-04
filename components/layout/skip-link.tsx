/**
 * Enlace de salto (skip link) para usuarios de teclado y lectores de pantalla.
 * Es el primer elemento enfocable de la página y apunta al contenido principal.
 *
 * Requisito para los layouts de ruta: el `<main>` debe llevar
 * `id="contenido-principal"` y `tabIndex={-1}`.
 */
function SkipLink() {
  return (
    <a
      href="#contenido-principal"
      className="sr-only rounded-md bg-primary px-4 py-3 text-small font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:shadow-overlay focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      Saltar al contenido principal
    </a>
  );
}

export { SkipLink };
