"use client";

import { Button as BaseButton } from "@base-ui/react/button";
import { ChevronsUpDown } from "lucide-react";
import { tv } from "tailwind-variants";
import type { ComponentProps, ReactNode } from "react";

const list = tv({ base: "min-w-0 text-sm" });
const row = tv({
  slots: {
    root: "flex min-h-8 min-w-0 items-center justify-between gap-2",
    label: "flex max-w-1/2 shrink-0 items-center gap-1 wrap-anywhere",
    value:
      "text-muted-foreground flex min-w-0 flex-col items-end text-end wrap-anywhere",
  },
});
const trigger = tv({
  slots: {
    root: "text-muted-foreground hover:bg-muted focus-visible:border-ring data-popup-open:border-ring flex min-h-8 max-w-full items-center gap-1 rounded-full border border-dashed border-transparent px-2 text-end outline-none disabled:opacity-50",
    value: "min-w-0 truncate",
    icon: "size-4 shrink-0",
  },
});

export function PropertyList({
  className,
  ...props
}: ComponentProps<"section">) {
  return (
    <section
      data-slot="property-list"
      className={list({ className })}
      {...props}
    />
  );
}

export type PropertyRowProps = {
  className?: string;
  label: ReactNode;
  action?: ReactNode;
  children: ReactNode;
};

export function PropertyRow({
  label,
  action,
  children,
  className,
}: PropertyRowProps) {
  const styles = row();
  return (
    <dl data-slot="property-row" className={styles.root({ className })}>
      <dt className={styles.label()}>
        {label}
        {action}
      </dt>
      <dd className={styles.value()}>{children}</dd>
    </dl>
  );
}

export function PropertyTrigger({
  children,
  className,
  ...props
}: ComponentProps<"button">) {
  const styles = trigger();
  return (
    <BaseButton
      type="button"
      data-slot="property-trigger"
      className={styles.root({ className })}
      {...props}
    >
      <span className={styles.value()}>{children}</span>
      <ChevronsUpDown aria-hidden className={styles.icon()} />
    </BaseButton>
  );
}
