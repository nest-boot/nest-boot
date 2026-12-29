"use client";

import { useRender } from "@base-ui/react/use-render";
import {
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
  tableFeatures,
} from "@tanstack/react-table";
import { MoreHorizontal } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import { createColumnFormatter, getColumnAlign } from "./format.js";
import type {
  DataTableColumnProps,
  DataTableProps,
  DataTableRender,
  DataTableRow,
  DataTableRowActionProps,
} from "./types.js";
import type { ReactNode } from "react";
import type { ColumnDef, Row } from "@tanstack/react-table";

// Keep table structure/pinning outside the replaceable content element.
function RenderContent<TState extends Record<string, unknown>>({
  render,
  state,
  children,
}: {
  render?: DataTableRender<TState>;
  state: TState;
  children?: ReactNode;
}) {
  return useRender({
    defaultTagName: "span",
    render:
      typeof render === "function"
        ? (props, { context }) => render(props, context)
        : render,
    state: { context: state },
    // Row data and functions belong to the render context, never DOM attributes.
    stateAttributesMapping: { context: () => null },
    props: { children },
  });
}

function RowActionItem<TData extends object>({
  action,
  row,
}: {
  action: DataTableRowActionProps<TData>;
  row: DataTableRow<TData>;
}) {
  const { render } = action;
  return (
    <DropdownMenuItem
      disabled={action.disabled}
      render={
        typeof render === "function"
          ? (props, state) =>
              render(props, {
                row,
                disabled: state.disabled,
                highlighted: state.highlighted,
              })
          : render
      }
      onClick={action.onClick ? () => action.onClick?.(row) : undefined}
    >
      {action.icon}
      {action.label}
    </DropdownMenuItem>
  );
}

export const features = tableFeatures({
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
});

export type InternalColumn<TData extends object> = ColumnDef<
  typeof features,
  TData
> &
  Pick<
    DataTableColumnProps<TData>,
    "pinned" | "align" | "hidden" | "listSlot"
  > & { listLabel?: ReactNode };

export function publicRow<TData extends object>(
  row: Row<typeof features, TData>,
): DataTableRow<TData> {
  return { id: row.id, index: row.index, original: row.original };
}

export function useTableColumns<TData extends object, TValue>({
  columns,
  locale,
  timeZone,
  rowActions,
  enableRowSelection,
  getRowSelectionLabel,
}: Pick<
  DataTableProps<TData, TValue>,
  "columns" | "locale" | "timeZone" | "rowActions" | "getRowSelectionLabel"
> & { enableRowSelection: boolean }) {
  const { t } = useTranslation("thread-ui");
  const hasRowActions = !!rowActions;

  return useMemo(() => {
    return [
      ...(enableRowSelection
        ? [
            {
              id: "$select",
              header: ({ table }) => {
                const selectable = table
                  .getRowModel()
                  .rows.filter((row) => row.getCanSelect());
                const count = selectable.filter((row) =>
                  row.getIsSelected(),
                ).length;
                const checked = count > 0 && count === selectable.length;
                return (
                  <Checkbox
                    aria-label={t("dataTable.selectAllRows")}
                    disabled={!selectable.length}
                    checked={checked}
                    indeterminate={!checked && count > 0}
                    onCheckedChange={() =>
                      table.toggleAllPageRowsSelected(!checked)
                    }
                  />
                );
              },
              cell: ({ row }) => (
                <Checkbox
                  aria-label={
                    getRowSelectionLabel?.(row.original) ??
                    t("dataTable.selectRow")
                  }
                  disabled={!row.getCanSelect()}
                  checked={row.getIsSelected()}
                  onCheckedChange={(value) => row.toggleSelected(!!value)}
                  onClick={(event) => event.stopPropagation()}
                />
              ),
              enableHiding: false,
              size: 32,
              pinned: "left",
            } satisfies InternalColumn<TData>,
          ]
        : []),
      ...columns.map((column, index): InternalColumn<TData> => {
        const format = createColumnFormatter(column, locale, timeZone);
        return {
          id: column.id ?? column.field ?? `column_${index}`,
          accessorKey:
            column.field === null ? undefined : (column.field ?? column.id),
          accessorFn: column.getValue,
          size: column.size,
          minSize: column.minSize,
          maxSize: column.maxSize,
          pinned: column.pinned,
          hidden: column.hidden,
          listSlot: column.listSlot,
          listLabel:
            typeof column.header === "function" ? (
              <RenderContent render={column.header} state={{ column }} />
            ) : (
              column.header
            ),
          align: getColumnAlign(column),
          header: () =>
            typeof column.header === "function" ? (
              <RenderContent render={column.header} state={{ column }} />
            ) : (
              column.header
            ),
          cell: (context) => {
            // Read the current accessor once. TanStack's per-row value cache is
            // keyed by column ID and can outlive changes to field/getValue.
            const value = context.column.accessorFn?.(
              context.row.original,
              context.row.index,
            ) as TValue;
            return (
              <RenderContent
                render={column.render}
                state={{
                  column,
                  row: publicRow(context.row),
                  getValue: () => value,
                }}
              >
                {format(value)}
              </RenderContent>
            );
          },
        };
      }),
      ...(hasRowActions
        ? [
            {
              id: "$actions",
              header: () => (
                <span className="sr-only">{t("dataTable.openRowActions")}</span>
              ),
              cell: ({ row }) => (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        aria-label={t("dataTable.openRowActions")}
                        className="cursor-pointer"
                        size="icon"
                        variant="ghost"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <MoreHorizontal />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    {rowActions?.(publicRow(row)).map((action) => (
                      <RowActionItem
                        key={action.label}
                        action={action}
                        row={publicRow(row)}
                      />
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ),
              size: 60,
              pinned: "right",
              align: "right",
            } satisfies InternalColumn<TData>,
          ]
        : []),
    ];
  }, [
    columns,
    enableRowSelection,
    getRowSelectionLabel,
    hasRowActions,
    rowActions,
    t,
    locale,
    timeZone,
  ]);
}
