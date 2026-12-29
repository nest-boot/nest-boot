"use client";

import { useId } from "react";
import { tv } from "tailwind-variants";
import { buttonVariants } from "@/components/thread-ui/button/index.js";
import { FieldTitle } from "@/components/thread-ui/field/index.js";
import type { ComponentProps, ReactNode } from "react";

const styles = tv({
  slots: {
    section: "grid min-w-0 gap-2",
    items: "flex min-w-0 flex-wrap items-center gap-1.5 *:max-w-full",
    chip: "max-w-full min-w-0 text-muted-foreground px-2 font-normal data-popup-open:bg-muted [&_svg]:size-3.5",
    value: "truncate",
  },
})();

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
  children,
  className,
  ...props
}: ComponentProps<"button"> & { icon?: ReactNode }) {
  return (
    <button
      type="button"
      data-slot="property-chip"
      className={buttonVariants({
        variant: "outline",
        size: "sm",
        className: styles.chip({ className }),
      })}
      {...props}
    >
      {icon}
      <span className={styles.value()}>{children}</span>
    </button>
  );
}
