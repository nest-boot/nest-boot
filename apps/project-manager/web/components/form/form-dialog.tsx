import { isEqual } from "lodash-es";
import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/thread-ui/dialog/index.js";
import type { ComponentProps, FormEvent, ReactNode } from "react";

export function FormDialog({
  title,
  size,
  children,
  pending,
  disabled,
  submitLabel,
  onSubmit,
  dirty,
  deferredDefaults,
  onConfirm,
  summary,
  onCancel,
}: {
  title: string;
  size?: ComponentProps<typeof DialogContent>["size"];
  children: ReactNode;
  pending: boolean;
  disabled?: boolean;
  dirty?: boolean;
  deferredDefaults?: Record<string, string>;
  submitLabel: string;
  summary?: ReactNode;
  onCancel: () => void;
} & (
  | { onSubmit: (event: FormEvent<HTMLFormElement>) => void; onConfirm?: never }
  | { onSubmit?: never; onConfirm: () => void }
)) {
  const formId = useId();
  const { t } = useTranslation("common");
  return (
    <Dialog
      open
      disablePointerDismissal={!!onSubmit}
      onOpenChange={(open) => {
        if (!open && !pending) onCancel();
      }}
    >
      <DialogContent
        size={size}
        className={
          onSubmit
            ? "flex min-w-0 flex-col overflow-hidden"
            : "flex min-w-0 flex-col"
        }
        showCloseButton={!pending}
      >
        <DialogHeader>
          <DialogTitle className="me-8">{title}</DialogTitle>
        </DialogHeader>
        {onSubmit ? (
          <DraftForm
            pending={pending}
            dirty={dirty}
            deferredDefaults={deferredDefaults}
            id={formId}
            className="-mx-6 -my-2 min-h-0 min-w-0 overflow-y-auto px-6 py-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!disabled && !pending) onSubmit(event);
            }}
          >
            {children}
          </DraftForm>
        ) : (
          <div className="flex min-h-0 min-w-0 flex-col gap-3" inert={pending}>
            {children}
          </div>
        )}
        <DialogFooter className="flex-row flex-wrap items-center justify-end">
          {summary}
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onCancel}
          >
            {t("action.cancel")}
          </Button>
          <Button
            type={onSubmit ? "submit" : "button"}
            form={onSubmit ? formId : undefined}
            onClick={onConfirm}
            loading={pending}
            disabled={pending || disabled}
          >
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Compare the same named controls as the native submit, including multi-value inputs. */
function readDraft(form: HTMLFormElement, defaults?: Record<string, string>) {
  const data = new FormData(form);
  for (const [key, value] of Object.entries(defaults ?? {})) {
    if (!data.has(key)) data.set(key, value);
  }
  // Empty custom fields can arrive after the editor opens.
  const fields = new Map<string, Array<string>>();
  for (const [key, value] of data) {
    if (typeof value === "string" && value)
      fields.set(key, [...(fields.get(key) ?? []), value]);
  }
  return fields;
}

function DraftForm({
  dirty = false,
  pending,
  deferredDefaults,
  ...props
}: Omit<ComponentProps<"form">, "ref"> & {
  dirty?: boolean;
  pending: boolean;
  deferredDefaults?: Record<string, string>;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const initial = useRef<ReturnType<typeof readDraft>>(null);
  useUnsavedChanges(
    () =>
      dirty ||
      (!!ref.current &&
        !isEqual(initial.current, readDraft(ref.current, deferredDefaults))),
    pending,
  );
  useEffect(() => {
    const form = ref.current!;
    initial.current = readDraft(form, deferredDefaults);
  }, []);
  return <form {...props} ref={ref} />;
}
