import { SaveBar as SaveBarView } from "@/components/thread-ui/save-bar/index.js";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes.js";
import type { FormSaveBarProps } from "@/components/thread-ui/save-bar/index.js";

type PageForm = {
  formId: string;
  dirty: boolean;
  pending: boolean;
  reset: () => void;
  saveAction?: Pick<FormSaveBarProps, "destructive" | "saveLabel">;
};

/** usePageForm already subscribes to changes and submission state. */
export function SaveBar({
  form,
  busy = false,
}: {
  form: PageForm;
  busy?: boolean;
}) {
  const pending = busy || form.pending;
  useUnsavedChanges(form.dirty, pending);
  return (
    <SaveBarView
      {...form.saveAction}
      form={form.formId}
      dirty={form.dirty}
      pending={pending}
      onDiscard={() => form.reset()}
    />
  );
}
