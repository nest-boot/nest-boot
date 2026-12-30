"use client";

import { Button as BaseButton } from "@base-ui/react/button";
import { useId } from "react";
import { tv } from "tailwind-variants";
import { buttonVariants } from "@/components/thread-ui/button/index.js";
import { FieldTitle } from "@/components/thread-ui/field/index.js";
import type { ComponentProps, ReactNode } from "react";
import type { VariantProps } from "tailwind-variants";

const styles = tv({
  slots: {
    section: "grid min-w-0 gap-2",
    items: "flex min-w-0 flex-wrap items-center gap-1.5 *:max-w-full",
    value: "truncate",
  },
})();

const chipVariants = tv({
  base: "max-w-full min-w-0 text-muted-foreground px-2 font-normal data-popup-open:bg-muted [&_svg]:size-3.5",
  variants: {
    variant: {
      outline: "",
      dashed: "border-dashed",
    },
  },
  defaultVariants: { variant: "outline" },
});

export function PropertyBar({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      data-slot="property-bar"
      aria-labelledby={id}
      className={styles.section()}
    >
      <FieldTitle id={id}>{label}</FieldTitle>
      <div className={styles.items()}>{children}</div>
    </section>
  );
}

export function PropertyChip({
  icon,
  variant,
  children,
  className,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof chipVariants> & { icon?: ReactNode }) {
  return (
    <BaseButton
      type="button"
      data-slot="property-chip"
      className={buttonVariants({
        variant: "outline",
        size: "sm",
        className: chipVariants({ variant, className }),
      })}
      {...props}
    >
      {icon}
      <span className={styles.value()}>{children}</span>
    </BaseButton>
  );
}
