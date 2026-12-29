import {
  CirclePlus,
  CircleX,
  Ellipsis,
  Eye,
  EyeOff,
  RefreshCw,
  Repeat2,
} from "lucide-react";
import { isEqual } from "lodash-es";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import { controlSurfaceVariants } from "@/components/thread-ui/common/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/thread-ui/tooltip/index.js";
import { Spinner } from "@/components/thread-ui/spinner/index.js";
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
    pill: [
      controlSurfaceVariants(),
      "flex min-w-0 items-center gap-0.5 rounded-full p-1 text-card-foreground transition-[color,box-shadow] duration-200 has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring/7 dark:has-[input:focus-visible]:ring-ring/18 group-data-[size=sm]/filter:py-[3px] @lg:py-0.5",
    ],
    actions: "hidden shrink-0 items-center @lg:flex",
    more: "group-data-[size=sm]/filter:size-6 text-foreground/75 @lg:hidden",
    spinner:
      "mx-1 shrink-0 text-foreground/65 group-data-[size=sm]/filter:size-3.5",
    search: "group/search flex min-w-0 flex-1 items-center",
    action: "group-data-[size=sm]/filter:size-6 text-foreground/75",
    save: "h-7 group-data-[size=sm]/filter:h-6 rounded-full px-2 text-sm",
    menu: "w-auto min-w-40 rounded-2xl ring-foreground/10",
  },
})();

function ViewActionButton({
  label,
  children,
  onClick,
  disabled,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label={label}
              className={styles.action()}
              disabled={disabled}
              size="icon-sm"
              type="button"
              variant="ghost"
              onClick={onClick}
            >
              {children}
            </Button>
          }
        />
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function DataFilterViewBar({
  views,
  value,
  children,
  defaultColumns,
  display,
  loading,
  expanded,
  onToggleFilters,
  onClear,
}: {
  expanded: boolean;
  onToggleFilters?: () => void;
  onClear?: () => void;
  views?: ResolvedDataFilterViews;
  value: DataFilterValue;
  children: ReactNode;
  defaultColumns?: Array<string>;
  display?: ReactNode;
  loading?: boolean;
}) {
  const { t } = useTranslation("thread-ui");
  const [dialog, setDialog] = useState<{ action: ViewAction; id: string }>();
  const selected = views?.selected;
  const target = dialog && views?.items.find((item) => item.id === dialog.id);
  function comparable(input: DataFilterValue) {
    return { ...input, columns: input.columns ?? defaultColumns };
  }
  const dirty =
    selected &&
    !isEqual(
      comparable(value),
      comparable(normalizeDataFilterValue(selected.value)),
    );
  const canUpdate = selected && !selected.readOnly && views?.onUpdate;
  const disabled = views?.disabled || selected?.disabled;
  function show(action: ViewAction, item: DataFilterView) {
    setDialog({ action, id: item.id });
  }
  function actions(item: DataFilterView, mobile: boolean) {
    if (!views) return null;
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
              <Repeat2 />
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
        {views && <DataFilterViewPicker views={views} onAction={show} />}
        <div className={styles.search()}>
          {children}
          {onClear && (
            <ViewActionButton
              label={t("dataFilter.views.clear")}
              onClick={onClear}
            >
              <CircleX />
            </ViewActionButton>
          )}
        </div>
        {loading && <Spinner className={styles.spinner()} />}
        {display}
        {onToggleFilters && (
          <ViewActionButton
            label={
              expanded
                ? t("dataFilter.views.hideFilters")
                : t("dataFilter.views.showFilters")
            }
            onClick={onToggleFilters}
          >
            {expanded ? <EyeOff /> : <Eye />}
          </ViewActionButton>
        )}
        {views && dirty && (
          <>
            <div className={styles.actions()}>
              <ViewActionButton
                disabled={disabled}
                label={t("dataFilter.views.reset")}
                onClick={() => views.onSelect(selected)}
              >
                <Repeat2 />
              </ViewActionButton>
              {(canUpdate || views.onCreate) && actions(selected, false)}
            </div>
            {actions(selected, true)}
          </>
        )}
      </div>
      {views && dialog && target && (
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
