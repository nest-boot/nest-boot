"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { ButtonGroup } from "@/components/thread-ui/button-group/index.js";
import type { DataTablePaginationProps, DataTableProps } from "./types.js";

const footerStyles = tv({
  slots: {
    root: "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2",
    content:
      "me-auto min-w-0 max-w-full wrap-anywhere has-[>[role=alert]]:w-full",
  },
  variants: {
    hasSummary: {
      true: { root: "mt-1 justify-end border-t px-3 pt-3 md:px-2" },
      false: { root: "justify-center" },
    },
  },
});

export function DataTableFooter({
  summary,
  pagination,
}: Pick<DataTableProps<object>, "summary" | "pagination">) {
  const hasSummary =
    summary != null && typeof summary !== "boolean" && summary !== "";
  if (!hasSummary && !pagination) return null;
  const styles = footerStyles({ hasSummary });
  return (
    <footer data-slot="data-table-footer" className={styles.root()}>
      {hasSummary && (
        <div data-slot="data-table-summary" className={styles.content()}>
          {summary}
        </div>
      )}
      {pagination && <DataTablePagination {...pagination} />}
    </footer>
  );
}

export function DataTablePagination(pagination: DataTablePaginationProps) {
  const { t } = useTranslation("thread-ui");
  return (
    <ButtonGroup>
      <Button
        aria-label={t("dataTable.previousPage")}
        disabled={!pagination.hasPreviousPage}
        size="icon"
        variant="outline"
        onClick={pagination.onPreviousPage}
      >
        <ChevronLeft />
      </Button>
      <Button
        aria-label={t("dataTable.nextPage")}
        disabled={!pagination.hasNextPage}
        size="icon"
        variant="outline"
        onClick={pagination.onNextPage}
      >
        <ChevronRight />
      </Button>
    </ButtonGroup>
  );
}
