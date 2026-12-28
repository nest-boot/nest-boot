import {
  SaveBar as SaveBarView,
  useSaveBar,
} from "@/components/thread-ui/save-bar/index.js";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes.js";
import type { FormSaveBarProps } from "@/components/thread-ui/save-bar/index.js";

type PageForm = FormSaveBarProps["form"] & {
  dirty?: boolean;
  saveAction?: Pick<FormSaveBarProps, "destructive" | "saveLabel">;
};

/** Use the same change detection for page navigation and save actions. */
export function SaveBar({ form }: { form: PageForm }) {
  const state = useSaveBar(form, form.dirty);
  useUnsavedChanges(state.dirty, state.pending);
  return <SaveBarView {...form.saveAction} {...state} />;
}
