import { useSelector } from "@tanstack/react-form";
import { submitForm } from "@/lib/form.js";
import type { AnyFormApi } from "@tanstack/react-form";
import type { FormEvent } from "react";

export interface PageFormOptions<Values> {
  changes: (values: Values) => object;
  writable?: boolean;
  saveAction?: (values: Values) => {
    destructive?: boolean;
    saveLabel?: string;
  };
}

/** Derive page actions from the same effective update as the submit handler. */
export function usePageForm<Form extends AnyFormApi>(
  form: Form,
  {
    changes,
    writable = true,
    saveAction,
  }: PageFormOptions<Form["state"]["values"]>,
) {
  const values: Form["state"]["values"] = useSelector(
    form.store,
    (state) => state.values,
  );
  const pending = useSelector(form.store, (state) => state.isSubmitting);
  const failed = useSelector(form.store, (state) => !!state.errorMap.onSubmit);
  const dirty = writable && Object.keys(changes(values)).length > 0;
  return {
    ...form,
    // Keep TanStack's live state getter for callbacks that run after an await.
    get state() {
      return form.state;
    },
    values,
    pending,
    failed,
    dirty,
    saveAction: saveAction?.(values),
    onSubmit: (event: FormEvent<HTMLFormElement>) =>
      void submitForm(event, form, !writable),
  };
}
