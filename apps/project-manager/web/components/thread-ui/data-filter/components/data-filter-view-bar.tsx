import {
  CirclePlus,
  CircleX,
  Ellipsis,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { isEqual } from "lodash-es";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import { normalizeDataFilterValue } from "../utils/index.js";
import { DataFilterViewDialog } from "./data-filter-view-dialog.js";
import { DataFilterViewPicker } from "./data-filter-view-picker.js";
import type { ViewAction } from "./data-filter-view-dialog.js";
import type { DataFilterValue, DataFilterView } from "../types/index.js";
import type { ResolvedDataFilterViews } from "../use-data-filter-views.js";
import type { ReactNode } from "react";

const styles = tv({
  slots: {
    root: "@container min-w-0",
    pill: "flex min-w-0 items-center gap-0.5 rounded-full border border-foreground/12 bg-popover p-1 text-popover-foreground shadow-[0_1px_3px_#0000000a,0_4px_14px_#00000006] transition-shadow has-[input:focus]:border-foreground/30 has-[input:focus]:shadow-md @lg:py-0.5",
    actions: "hidden shrink-0 items-center @lg:flex",
    more: "text-foreground/75 @lg:hidden",
    search: "group/search flex min-w-0 flex-1 items-center",
    clear:
      "hidden text-foreground/65 group-focus-within/search:inline-flex @lg:inline-flex",
    reset: "text-foreground/75",
    save: "h-7 rounded-full px-2 text-[13px]",
    menu: "w-auto min-w-40 rounded-2xl ring-foreground/10",
  },
})();

export function DataFilterViewBar({
  views,
  value,
  children,
  defaultColumns,
  display,
}: {
  views: ResolvedDataFilterViews;
  value: DataFilterValue;
  children: ReactNode;
  defaultColumns?: Array<string>;
  display?: ReactNode;
}) {
  const { t } = useTranslation("thread-ui");
  const [dialog, setDialog] = useState<{ action: ViewAction; id: string }>();
  const { selected } = views;
  const target = dialog && views.items.find((item) => item.id === dialog.id);
  function comparable(input: DataFilterValue) {
    return { ...input, columns: input.columns ?? defaultColumns };
  }
  const dirty =
    selected &&
    !isEqual(
      comparable(value),
      comparable(normalizeDataFilterValue(selected.value)),
    );
  const canUpdate = selected && !selected.readOnly && views.onUpdate;
  const disabled = views.disabled || selected?.disabled;
  function show(action: ViewAction, item: DataFilterView) {
    setDialog({ action, id: item.id });
  }
  function actions(item: DataFilterView, mobile: boolean) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            mobile ? (
              <Button
                aria-label={t("dataFilter.views.more")}
                className={styles.more()}
                disabled={disabled}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <Ellipsis />
              </Button>
            ) : (
              <Button
                className={styles.save()}
                disabled={disabled}
                type="button"
                variant="ghost"
              >
                {t("dataFilter.views.save")}
              </Button>
            )
          }
        />
        <DropdownMenuContent align="end" className={styles.menu()}>
          {views.onUpdate && (
            <DropdownMenuItem
              disabled={!canUpdate}
              onClick={() => show("update", item)}
            >
              <RefreshCw />
              {t("dataFilter.views.update")}
            </DropdownMenuItem>
          )}
          {views.onCreate && (
            <DropdownMenuItem onClick={() => show("create", item)}>
              <CirclePlus />
              {t("dataFilter.views.create")}
            </DropdownMenuItem>
          )}
          {mobile && (
            <DropdownMenuItem onClick={() => views.onSelect(item)}>
              <RotateCcw />
              {t("dataFilter.views.reset")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <div className={styles.root()} data-slot="data-filter-views">
      <div className={styles.pill()}>
        <DataFilterViewPicker views={views} onAction={show} />
        <div className={styles.search()}>
          {children}
          {views.onClear && (
            <Button
              aria-label={t("dataFilter.views.clear")}
              className={styles.clear()}
              size="icon-sm"
              type="button"
              variant="ghost"
              onClick={views.onClear}
            >
              <CircleX />
            </Button>
          )}
        </div>
        {display}
        {dirty && (
          <>
            <div className={styles.actions()}>
              <Button
                aria-label={t("dataFilter.views.reset")}
                className={styles.reset()}
                disabled={disabled}
                size="icon-sm"
                type="button"
                variant="ghost"
                onClick={() => views.onSelect(selected)}
              >
                <RotateCcw />
              </Button>
              {(canUpdate || views.onCreate) && actions(selected, false)}
            </div>
            {actions(selected, true)}
          </>
        )}
      </div>
      {dialog && target && (
        <DataFilterViewDialog
          action={dialog.action}
          selected={target}
          value={value}
          views={views}
          onClose={() => setDialog(undefined)}
        />
      )}
    </div>
  );
}
