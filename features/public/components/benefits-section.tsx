import { homeBenefits } from "@/features/public/home-content";

/** Beneficios reales del sitio (sin cifras ni promesas no verificables). */
export function BenefitsSection() {
  return (
    <section aria-labelledby="beneficios" className="py-12 sm:py-16">
      <div className="container-page">
        <div className="max-w-2xl">
          <h2
            id="beneficios"
            className="text-h2 font-semibold text-foreground"
          >
            Por qué CalculaCO
          </h2>
          <p className="mt-2 text-body text-muted-foreground">
            Herramientas de estimación con fórmulas verificables, fuentes
            identificadas y foco en la privacidad de tus datos.
          </p>
        </div>

        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {homeBenefits.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <li
                key={benefit.title}
                className="rounded-xl border border-border bg-card p-5 shadow-soft"
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <h3 className="mt-4 text-h4 font-semibold text-foreground">
                  {benefit.title}
                </h3>
                <p className="mt-2 text-small leading-relaxed text-muted-foreground">
                  {benefit.description}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
