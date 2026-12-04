import { Fragment } from "react";
import Link from "next/link";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export type BreadcrumbEntry = {
  name: string;
  href?: string;
};

/**
 * Migas de pan visibles. El último elemento se marca como página actual
 * (`aria-current="page"`). Los datos estructurados `BreadcrumbList` se emiten por
 * separado con `JsonLd` para no duplicar el texto en el DOM.
 */
export function PageBreadcrumbs({ items }: { items: BreadcrumbEntry[] }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          const isLink = !isLast && Boolean(item.href);
          return (
            <Fragment key={`${item.name}-${index}`}>
              <BreadcrumbItem>
                {isLink && item.href ? (
                  <BreadcrumbLink asChild>
                    <Link href={item.href}>{item.name}</Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage>{item.name}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
              {isLink ? <BreadcrumbSeparator /> : null}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
