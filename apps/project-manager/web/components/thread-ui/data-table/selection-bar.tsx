"use client";

import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "../button/index.js";
import { Checkbox } from "../checkbox/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../dropdown-menu/index.js";
import type { ReactNode } from "react";

const bar = tv({
  slots: {
    root: "flex items-center gap-2",
    trigger: "",
    menu: "w-max max-w-[calc(100vw-2rem)]",
  },
  variants: {
    isListLayout: {
      true: {
        root: "fixed bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] left-1/2 z-30 w-max min-w-60 max-w-[calc(100vw-2rem)] -translate-x-1/2 justify-between rounded-full dark bg-background p-1.5 text-foreground shadow-lg ring-1 ring-foreground/10",
        trigger: "min-w-0 shrink",
        menu: "dark",
      },
      false: { root: "absolute inset-x-0 top-0 z-10 h-10 bg-muted px-2" },
    },
  },
});

export function SelectionBar({
  isListLayout,
  selectedRowCount,
  selectableRowCount,
  allRowsSelected,
  onPageSelectionChange,
  onSelectAll,
  children,
}: {
  isListLayout: boolean;
  selectedRowCount: number;
  selectableRowCount: number;
  allRowsSelected: boolean;
  onPageSelectionChange: (selected: boolean) => void;
  onSelectAll?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("thread-ui");
  const styles = bar({ isListLayout });
  const isPageSelected =
    selectableRowCount > 0 && selectedRowCount === selectableRowCount;
  return (
    <div
      data-slot="selection-bar"
      className={styles.root()}
      role="group"
      aria-label={t("dataTable.selection")}
    >
      {!isListLayout && (
        <Checkbox
          aria-label={t("dataTable.selectAllRows")}
          checked={isPageSelected}
          disabled={!selectableRowCount && !allRowsSelected}
          indeterminate={!isPageSelected && selectedRowCount > 0}
          onCheckedChange={() =>
            onPageSelectionChange(!allRowsSelected && !isPageSelected)
          }
        />
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size={isListLayout ? "lg" : "sm"}
              variant={isListLayout ? "secondary" : "ghost"}
              className={styles.trigger()}
            >
              <span aria-live="polite" className="truncate">
                {allRowsSelected
                  ? t("dataTable.allSelected")
                  : t("dataTable.selectedRows", { count: selectedRowCount })}
              </span>
              <ChevronDown />
            </Button>
          }
        />
        <DropdownMenuContent
          side={isListLayout ? "top" : "bottom"}
          className={styles.menu()}
        >
          {selectableRowCount > 0 && !isPageSelected && (
            <DropdownMenuItem onClick={() => onPageSelectionChange(true)}>
              {t("dataTable.selectAllRowsOnPage", {
                count: selectableRowCount,
              })}
            </DropdownMenuItem>
          )}
          {onSelectAll && !allRowsSelected && (
            <DropdownMenuItem onClick={onSelectAll}>
              {t("dataTable.selectAll")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => onPageSelectionChange(false)}>
            {t("dataTable.unselectAll")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {children}
    </div>
  );
}
