import { isEqual } from "lodash-es";
import { useEffect, useRef } from "react";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes.js";
import type { ComponentProps } from "react";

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

export function InlineEditor({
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
    // Let the row menu restore focus before moving it to the new editor.
    const frame = requestAnimationFrame(() => {
      const first = form.querySelector<HTMLElement>(
        'input:not([type="hidden"],[type="file"],:disabled),textarea:not(:disabled)',
      );
      first?.focus({ preventScroll: true });
      form.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return <form {...props} ref={ref} />;
}
