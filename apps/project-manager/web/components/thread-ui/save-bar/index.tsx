"use client";

import { useSelector } from "@tanstack/react-form";
import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { LayoutTopOverlay } from "@/components/thread-ui/layout/index.js";
import type { AnyFormApi } from "@tanstack/react-form";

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

interface SaveBarOptions {
  label?: string;
  discardLabel?: string;
  saveLabel?: string;
  destructive?: boolean;
  /** Override the default comparison when only some edits affect the update. */
  dirty?: boolean;
}

export interface ControlledSaveBarProps extends SaveBarOptions {
  form: string;
  pending: boolean;
  onDiscard: () => void;
}

export interface FormSaveBarProps extends SaveBarOptions {
  form: AnyFormApi;
  pending?: never;
  onDiscard?: never;
}

export type SaveBarProps = ControlledSaveBarProps | FormSaveBarProps;

/** Share the bar's effective state with application navigation guards. */
export function useSaveBar(form: AnyFormApi, dirty?: boolean) {
  const pending = useSelector(form.store, (state) => state.isSubmitting);
  const changed = useSelector(form.store, (state) => !state.isDefaultValue);
  return {
    form: form.formId,
    dirty: dirty ?? changed,
    pending,
    onDiscard: () => form.reset(),
  };
}

export function SaveBar(props: SaveBarProps) {
  return props.onDiscard === undefined ? (
    <FormSaveBar {...props} />
  ) : (
    <SaveBarView {...props} />
  );
}

function FormSaveBar({ form, dirty, ...options }: FormSaveBarProps) {
  const state = useSaveBar(form, dirty);
  return <SaveBarView {...options} {...state} />;
}

function SaveBarView({
  form,
  pending,
  onDiscard,
  dirty = true,
  label,
  discardLabel,
  saveLabel,
  destructive,
}: ControlledSaveBarProps) {
  const { t } = useTranslation("thread-ui");
  if (!dirty) return null;
  const status = label ?? t("saveBar.unsaved", "Unsaved changes");
  const discard = discardLabel ?? t("saveBar.discard", "Discard");
  const save = saveLabel ?? t("saveBar.save", "Save");
  const styles = saveBarStyles({ destructive });
  return (
    <LayoutTopOverlay>
      <section
        aria-label={status}
        className={styles.root()}
        data-slot="save-bar"
      >
        <span className={styles.status()} role="status">
          {status}
        </span>
        <Button
          aria-label={discard}
          className={styles.discard()}
          disabled={pending}
          type="button"
          variant="outline"
          onClick={onDiscard}
        >
          <X aria-hidden className={styles.icon()} />
          <span className={styles.text()}>{discard}</span>
        </Button>
        <Button
          aria-label={save}
          className={styles.save()}
          form={form}
          loading={pending}
          type="submit"
        >
          <Check aria-hidden className={styles.icon()} />
          <span className={styles.text()}>{save}</span>
        </Button>
      </section>
    </LayoutTopOverlay>
  );
}
