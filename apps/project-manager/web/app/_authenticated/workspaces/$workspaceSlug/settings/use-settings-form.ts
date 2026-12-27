import { useForm, useSelector } from "@tanstack/react-form";
import { defaultFormOptions, submitForm } from "@/lib/form.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { toast } from "@/components/thread-ui/toast/index.js";
import type { WorkspaceSettingsUpdateInput } from "@/gql/graphql.js";
import type { FormEvent } from "react";

/** Use the same effective update for the action bar and the mutation. */
export function useSettingsForm<Values extends object>({
  defaultValues,
  writable,
  changes,
  save,
  refresh,
  saved,
  failed,
  onSaved,
}: {
  defaultValues: Values;
  writable: boolean;
  changes: (value: Values) => WorkspaceSettingsUpdateInput;
  save: (input: WorkspaceSettingsUpdateInput) => Promise<unknown>;
  refresh: () => Promise<unknown>;
  saved: string;
  failed: string;
  onSaved?: () => void;
}) {
  const form = useForm({
    ...defaultFormOptions,
    defaultValues,
    onSubmit: async ({ value, formApi }) => {
      const input = changes(value);
      if (!writable || !Object.keys(input).length) return;
      try {
        await save(input);
      } catch {
        formApi.setErrorMap({ onSubmit: { form: failed, fields: {} } });
        return;
      }
      toast.add({ type: "success", title: saved });
      await refreshAfterMutation(refresh, { retryInPage: true });
      formApi.reset();
      onSaved?.();
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const pending = useSelector(form.store, (state) => state.isSubmitting);
  const error = useSelector(form.store, (state) => state.errorMap.onSubmit);
  return {
    form,
    values,
    pending,
    failed: !!error,
    dirty: writable && Object.keys(changes(values)).length > 0,
    onSubmit: (event: FormEvent<HTMLFormElement>) =>
      void submitForm(event, form, !writable),
  };
}
