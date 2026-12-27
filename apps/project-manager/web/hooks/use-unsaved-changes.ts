import { useBlocker } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { alertDialog } from "@/components/thread-ui/alert-dialog/index.js";

/** Filters on the same screen leave the editor mounted. */
export function useUnsavedChanges(
  dirty: boolean | (() => boolean),
  pending = false,
) {
  const { t } = useTranslation();
  useBlocker({
    disabled: !dirty && !pending,
    enableBeforeUnload: pending || dirty,
    shouldBlockFn: async ({ current, next }) => {
      if (current.pathname === next.pathname) return false;
      if (pending) return true;
      if (typeof dirty === "function" && !dirty()) return false;
      return !(await alertDialog({
        title: t("common:changes.leave"),
        description: t("common:changes.warning"),
        confirmText: t("common:action.discard"),
        cancelText: t("common:action.cancel"),
        variant: "destructive",
      }));
    },
  });
}
