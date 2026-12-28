"use client";

import { Check, X } from "lucide-react";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { LayoutTopOverlay } from "@/components/thread-ui/layout/index.js";

const actionClassName = "size-10 rounded-full p-0 md:h-8 md:w-auto md:px-3";

const saveBarStyles = tv({
  slots: {
    root: "pointer-events-auto flex w-full max-w-full items-center justify-between gap-1 max-md:h-16 max-md:bg-sidebar max-md:py-3 max-md:pl-[calc(1rem+env(safe-area-inset-left))] max-md:pr-[calc(1rem+env(safe-area-inset-right))] max-md:shadow-[inset_0_-1px_var(--border)] md:mt-2 md:w-fit md:rounded-full md:bg-foreground md:p-1 md:ps-4 md:text-background md:shadow-lg",
    status: "sr-only text-sm font-medium md:not-sr-only md:me-3 md:truncate",
    discard: [
      actionClassName,
      "md:bg-background/15 md:hover:bg-background/25 md:border-transparent",
    ],
    save: [actionClassName, "max-md:bg-clip-border"],
    icon: "size-5 md:hidden",
    text: "hidden md:inline",
  },
  variants: {
    destructive: {
      true: { save: "bg-destructive hover:bg-destructive/90 text-white" },
      false: {
        save: "bg-foreground text-background hover:bg-foreground/90 md:bg-background md:text-foreground md:hover:bg-background/90",
      },
    },
  },
  defaultVariants: { destructive: false },
});

export interface SaveBarProps {
  form: string;
  pending: boolean;
  onDiscard: () => void;
  label: string;
  discardLabel: string;
  saveLabel: string;
  destructive?: boolean;
}

export function SaveBar({
  form,
  pending,
  onDiscard,
  label,
  discardLabel,
  saveLabel,
  destructive,
}: SaveBarProps) {
  const styles = saveBarStyles({ destructive });
  return (
    <LayoutTopOverlay>
      <section
        aria-label={label}
        className={styles.root()}
        data-slot="save-bar"
      >
        <span className={styles.status()} role="status">
          {label}
        </span>
        <Button
          aria-label={discardLabel}
          className={styles.discard()}
          disabled={pending}
          type="button"
          variant="outline"
          onClick={onDiscard}
        >
          <X aria-hidden className={styles.icon()} />
          <span className={styles.text()}>{discardLabel}</span>
        </Button>
        <Button
          aria-label={saveLabel}
          className={styles.save()}
          form={form}
          loading={pending}
          type="submit"
        >
          <Check aria-hidden className={styles.icon()} />
          <span className={styles.text()}>{saveLabel}</span>
        </Button>
      </section>
    </LayoutTopOverlay>
  );
}
