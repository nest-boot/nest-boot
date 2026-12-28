import { useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/thread-ui/dialog/index.js";
import { Input } from "@/components/thread-ui/input/index.js";
import type {
  DataFilterValue,
  DataFilterView,
  DataFilterViews,
} from "../types/index.js";

export type ViewAction =
  | "create"
  | "duplicate"
  | "rename"
  | "update"
  | "delete"
  | "share";
const styles = tv({
  slots: {
    body: "grid gap-4",
    dialog: "rounded-2xl shadow-xl",
    primary: "bg-foreground text-background hover:bg-foreground/90",
    error: "text-sm text-destructive",
    description: "break-all",
  },
})();

export function DataFilterViewDialog({
  action,
  views,
  selected,
  value,
  onClose,
}: {
  action: ViewAction;
  views: DataFilterViews;
  selected: DataFilterView;
  value: DataFilterValue;
  onClose: () => void;
}) {
  const { t } = useTranslation("thread-ui");
  const [name, setName] = useState(action === "rename" ? selected.name : "");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const named =
    action === "rename" || action === "create" || action === "duplicate";
  const title = {
    create: t("dataFilter.views.create"),
    duplicate: t("dataFilter.views.duplicate"),
    rename: t("dataFilter.views.rename"),
    update: t("dataFilter.views.update"),
    delete: t("dataFilter.views.delete"),
    share: selected.shared
      ? t("dataFilter.views.unshare")
      : t("dataFilter.views.share"),
  }[action];
  const disabled =
    pending ||
    views.disabled ||
    selected.disabled ||
    (named && !name.trim()) ||
    (action === "rename" && name.trim() === selected.name) ||
    (selected.readOnly && action !== "create" && action !== "duplicate");
  async function submit() {
    if (disabled) return;
    setPending(true);
    setFailed(false);
    try {
      switch (action) {
        case "create":
          await views.onCreate?.(name.trim(), value);
          break;
        case "duplicate":
          await views.onCreate?.(name.trim(), selected.value);
          break;
        case "rename":
          await views.onRename?.(selected.id, name.trim());
          break;
        case "delete":
          await views.onDelete?.(selected.id);
          break;
        case "update":
          await views.onUpdate?.(selected.id, value);
          break;
        case "share":
          await views.onShare?.(selected.id, !selected.shared);
          break;
      }
      onClose();
    } catch {
      setFailed(true);
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className={styles.dialog()} showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {!named && (
            <DialogDescription className={styles.description()}>
              {action === "delete"
                ? t("dataFilter.views.confirmDelete", { name: selected.name })
                : action === "share"
                  ? selected.shared
                    ? t("dataFilter.views.confirmUnshare", {
                        name: selected.name,
                      })
                    : t("dataFilter.views.confirmShare", {
                        name: selected.name,
                      })
                  : t("dataFilter.views.confirmUpdate", {
                      name: selected.name,
                    })}
            </DialogDescription>
          )}
        </DialogHeader>
        <div className={styles.body()}>
          {named && (
            <Input
              label={t("dataFilter.views.name")}
              maxLength={views.maxNameLength}
              value={name}
              disabled={pending}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void submit();
                }
              }}
            />
          )}
          {failed && (
            <p className={styles.error()} role="alert">
              {t("dataFilter.views.failed")}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onClose}
            >
              {t("dataFilter.views.cancel")}
            </Button>
            <Button
              type="button"
              className={action === "delete" ? undefined : styles.primary()}
              variant={action === "delete" ? "destructive" : "default"}
              loading={pending}
              disabled={disabled}
              onClick={() => void submit()}
            >
              {named ? t("dataFilter.views.save") : title}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
