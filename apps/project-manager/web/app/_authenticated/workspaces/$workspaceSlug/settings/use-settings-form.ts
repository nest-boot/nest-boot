import { useRouter } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { usePageForm } from "@/hooks/use-page-form.js";
import { defaultFormOptions } from "@/lib/form.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { toast } from "@/components/thread-ui/toast/index.js";
import type { PageFormOptions } from "@/hooks/use-page-form.js";
import type { WorkspaceSettingsUpdateInput } from "@/gql/graphql.js";

/** Use the same effective update for the action bar and the mutation. */
export function useSettingsForm<Values extends object>({
  defaultValues,
  writable,
  changes,
  saveAction,
  save,
  refresh,
  saved,
  failed,
}: {
  defaultValues: Values;
  writable: boolean;
  changes: (value: Values) => WorkspaceSettingsUpdateInput;
  saveAction?: PageFormOptions<Values>["saveAction"];
  save: (input: WorkspaceSettingsUpdateInput) => Promise<unknown>;
  refresh: () => Promise<unknown>;
  saved: string;
  failed: string;
}) {
  const router = useRouter();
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
      // Release the form's navigation guard before exposing newly enabled links.
      formApi.reset();
      if (
        input.cyclesEnabled !== undefined ||
        input.triageEnabled !== undefined ||
        input.triageRequirePriority !== undefined
      ) {
        await refreshAfterMutation(() => router.invalidate(), {
          retryInPage: true,
        });
      }
    },
  });
  return usePageForm(form, { changes, writable, saveAction });
}
