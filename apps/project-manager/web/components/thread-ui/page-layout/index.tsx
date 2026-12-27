import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils.js";
import type { VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";

export type PageLayoutProps = ComponentProps<"div">;

/** Arranges sections using the available container width, independently of Page. */
export function PageLayout({ className, ...props }: PageLayoutProps) {
  return (
    <div
      {...props}
      data-slot="page-layout"
      className={cn(
        "@container/page-layout grid min-w-0 grid-cols-6 items-start gap-4",
        className,
      )}
    />
  );
}

const sectionVariants = cva("col-span-full flex min-w-0 flex-col gap-4", {
  variants: {
    span: {
      full: "",
      "1/2": "@3xl/page-layout:col-span-3",
      "1/3": "@3xl/page-layout:col-span-2",
      "2/3": "@3xl/page-layout:col-span-4",
    },
  },
  defaultVariants: {
    span: "full",
  },
});

export type PageLayoutSectionProps = Omit<ComponentProps<"div">, "title"> &
  VariantProps<typeof sectionVariants> & {
    title?: ReactNode;
    description?: ReactNode;
  };

export function PageLayoutSection({
  className,
  span = "full",
  title,
  description,
  children,
  ...props
}: PageLayoutSectionProps) {
  const hasHeading = title != null || description != null;
  return (
    <div
      {...props}
      data-slot="page-layout-section"
      className={cn(
        sectionVariants({ span }),
        hasHeading && "gap-3",
        hasHeading &&
          (span === "full"
            ? "not-first:mt-3 md:not-first:mt-4"
            : "@max-3xl/page-layout:not-first:mt-3 md:@max-3xl/page-layout:not-first:mt-4"),
        className,
      )}
    >
      {hasHeading && (
        <div className="space-y-0.5">
          {title != null && (
            <h2 className="text-sm font-medium md:text-base">{title}</h2>
          )}
          {description != null && (
            <div className="text-muted-foreground text-sm">{description}</div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
