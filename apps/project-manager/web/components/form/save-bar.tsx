import { useTranslation } from "react-i18next";
import { SaveBar as SaveBarView } from "@/components/thread-ui/save-bar/index.js";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes.js";
import type { SaveBarProps } from "@/components/thread-ui/save-bar/index.js";

type FormSaveBarProps = Omit<
  SaveBarProps,
  "label" | "discardLabel" | "saveLabel"
> & {
  dirty: boolean;
  saveLabel?: string;
};

export function SaveBar({ dirty, saveLabel, ...props }: FormSaveBarProps) {
  const { t } = useTranslation();
  useUnsavedChanges(dirty, props.pending);
  if (!dirty) return null;

  return (
    <SaveBarView
      {...props}
      label={t("common:changes.unsaved")}
      discardLabel={t("common:action.discard")}
      saveLabel={saveLabel ?? t("common:action.save")}
    />
  );
}
