"use client";

import { useTable } from "@tanstack/react-table";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { twMerge } from "tailwind-variants";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { ButtonGroup } from "@/components/thread-ui/button-group/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import {
  ScrollArea,
  ScrollBar,
} from "@/components/thread-ui/scroll-area/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/thread-ui/table/index.js";
import { DataListRow, useListLayout } from "./list.js";
import { features, publicRow, useTableColumns } from "./use-table-columns.js";
import type { DataTableProps } from "./types.js";
import type { CSSProperties, ReactNode } from "react";
import type { Column, RowSelectionState } from "@tanstack/react-table";
import type { InternalColumn } from "./use-table-columns.js";

export type * from "./types.js";
export { createDataTableColumnHelper } from "./column-helper.js";
export type {
  DataTableColumnHelper,
  DataTableInferredColumn,
} from "./column-helper.js";

// Internal render callbacks are render functions, not component types. Keeping
// this component stable preserves child state when column options are recreated.
function TableContent<TContext>({
  render,
  context,
}: {
  render?: ReactNode | ((context: TContext) => ReactNode);
  context: TContext;
}) {
  return typeof render === "function" ? render(context) : render;
}

function getColumnClassNames<TData extends object>(
  column: Column<typeof features, TData>,
): string {
  const isPinned = column.getIsPinned();
  const { align = "left" } = column.columnDef as InternalColumn<TData>;
  return twMerge(
    { left: "text-left", center: "text-center", right: "text-right" }[align],
    "w-(--column-width)",
    isPinned ? "sticky z-1" : "relative z-0",
    isPinned === "start" && "left-(--column-offset)",
    isPinned === "end" && "right-(--column-offset)",
  );
}

function defaultGetRowId<TData extends object>(
  row: TData,
  index: number,
): string {
  return (
    "id" in row && (typeof row.id === "string" || typeof row.id === "number")
      ? row.id
      : index
  ).toString();
}

interface SelectionState {
  rows: RowSelectionState;
  all: boolean;
}

export function DataTable<TData extends object, TValue = unknown>({
  columns,
  data,
  locale,
  timeZone,
  pagination,
  variant = "auto",
  bulkActions,
  empty,
  onRowSelectionChange,
  onAllRowsSelectedChange,
  getRowId = defaultGetRowId,
  rowActions,
  onRowClick,
  onRowDragOver,
  onRowDrop,
}: DataTableProps<TData, TValue>) {
  const { t } = useTranslation("thread-ui");
  const list = useListLayout(variant);
  const hasRowSelection = !!onRowSelectionChange;
  const tableColumns = useTableColumns({
    columns,
    locale,
    timeZone,
    rowActions,
    hasRowSelection,
  });
  const currentRowIds = useMemo(
    () => new Set(data.map(getRowId)),
    [data, getRowId],
  );
  const [selection, setSelection] = useState<SelectionState>({
    rows: {},
    all: false,
  });
  const rowSelection = selection.rows;
  const allRowsSelected = selection.all;
  const selectedIds = Object.keys(rowSelection);
  const hasMissingRows = selectedIds.some((id) => !currentRowIds.has(id));
  const allCurrentRowsSelected =
    currentRowIds.size > 0 &&
    [...currentRowIds].every((id) => rowSelection[id]);

  // Reconcile before rendering the table so the toolbar and callbacks always
  // describe the supplied data. Returning to an old page must not revive IDs.
  if (
    hasMissingRows ||
    (allRowsSelected && !allCurrentRowsSelected) ||
    (!hasRowSelection && selectedIds.length > 0)
  ) {
    setSelection({
      rows: hasRowSelection
        ? Object.fromEntries(
            selectedIds
              .filter((id) => currentRowIds.has(id))
              .map((id) => [id, true]),
          )
        : {},
      all: false,
    });
  }

  const handleRowSelectionChange = useCallback(
    (
      update:
        | RowSelectionState
        | ((previous: RowSelectionState) => RowSelectionState),
    ) => {
      setSelection((current) => {
        const next =
          typeof update === "function" ? update(current.rows) : update;
        const rows = Object.fromEntries(
          Object.entries(next).filter(
            ([id, selected]) => selected && currentRowIds.has(id),
          ),
        );
        return {
          rows,
          all: current.all && Object.keys(current.rows).every((id) => rows[id]),
        };
      });
    },
    [currentRowIds],
  );

  const onRowSelectionChangeRef = useRef(onRowSelectionChange);
  const onAllRowsSelectedChangeRef = useRef(onAllRowsSelectedChange);
  const selectedRowCount = selectedIds.length;

  useEffect(() => {
    onRowSelectionChangeRef.current = onRowSelectionChange;
    onAllRowsSelectedChangeRef.current = onAllRowsSelectedChange;
  }, [onRowSelectionChange, onAllRowsSelectedChange]);

  const table = useTable({
    features,
    data,
    columns: tableColumns,
    state: {
      columnVisibility: Object.fromEntries(
        tableColumns.map((column) => [column.id!, !column.hidden]),
      ),
      columnPinning: {
        start: tableColumns
          .filter((column) => column.pinned === "left")
          .map((column) => column.id!),
        end: tableColumns
          .filter((column) => column.pinned === "right")
          .map((column) => column.id!),
      },
      rowSelection,
    },
    getRowId,
    onRowSelectionChange: handleRowSelectionChange,
  });

  const lastSelectedRows = useRef<Array<TData> | undefined>(undefined);
  useEffect(() => {
    const rows = table.getSelectedRowModel().rows.map((row) => row.original);
    const previous = lastSelectedRows.current;
    if (
      !previous ||
      previous.length !== rows.length ||
      rows.some((row, index) => row !== previous[index])
    ) {
      lastSelectedRows.current = rows;
      onRowSelectionChangeRef.current?.(rows);
    }
  }, [rowSelection, data, table]);

  const previousAllRowsSelected = useRef(false);
  useEffect(() => {
    if (previousAllRowsSelected.current !== allRowsSelected) {
      previousAllRowsSelected.current = allRowsSelected;
      onAllRowsSelectedChangeRef.current?.(allRowsSelected);
    }
  }, [allRowsSelected]);

  const handleAllRowsSelectedChange = useCallback((all: boolean) => {
    setSelection((current) => ({ ...current, all }));
  }, []);

  const emptyState = empty ?? (
    <Empty
      description={t("dataTable.emptyDescription")}
      title={t("dataTable.emptyTitle")}
    />
  );
  const rows = table.getRowModel().rows;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="relative min-w-0 overflow-hidden rounded-md">
        {selectedRowCount > 0 && (
          <div className="bg-card absolute top-0 left-0 z-100 flex h-10 w-full items-center gap-2 px-2">
            <Checkbox
              aria-label={t("dataTable.selectAllRows")}
              checked={table.getIsAllPageRowsSelected()}
              onCheckedChange={(value) =>
                table.toggleAllPageRowsSelected(!!value)
              }
            />

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button size="xs" variant="ghost">
                    {allRowsSelected
                      ? t("dataTable.allSelected")
                      : t("dataTable.selectedRows", {
                          count: selectedRowCount,
                        })}
                    <ChevronDown />
                  </Button>
                }
              />
              <DropdownMenuContent>
                <DropdownMenuGroup>
                  {!table.getIsAllPageRowsSelected() && (
                    <DropdownMenuItem
                      onClick={() => table.toggleAllPageRowsSelected(true)}
                    >
                      {t("dataTable.selectAllRowsOnPage", {
                        count: table.getRowModel().rows.length,
                      })}
                    </DropdownMenuItem>
                  )}

                  {!allRowsSelected && (
                    <DropdownMenuItem
                      onClick={() => {
                        table.toggleAllPageRowsSelected(true);
                        handleAllRowsSelectedChange(true);
                      }}
                    >
                      {t("dataTable.selectAll")}
                    </DropdownMenuItem>
                  )}

                  <DropdownMenuItem
                    onClick={() => {
                      table.toggleAllPageRowsSelected(false);
                      handleAllRowsSelectedChange(false);
                    }}
                  >
                    {t("dataTable.unselectAll")}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            {bulkActions}
          </div>
        )}

        {list ? (
          <div data-slot="data-table-list" className="bg-card">
            {hasRowSelection && (
              <div
                inert={selectedRowCount > 0}
                className="flex h-10 items-center border-b px-3"
              >
                <Checkbox
                  aria-label={t("dataTable.selectAllRows")}
                  checked={table.getIsAllPageRowsSelected()}
                  onCheckedChange={(value) =>
                    table.toggleAllPageRowsSelected(!!value)
                  }
                />
              </div>
            )}
            {rows.length ? (
              <ul className="divide-y">
                {rows.map((row) => (
                  <DataListRow
                    key={row.id}
                    selected={row.getIsSelected()}
                    onClick={onRowClick && (() => onRowClick(publicRow(row)))}
                    onDragOver={
                      onRowDragOver &&
                      ((event) => onRowDragOver(event, publicRow(row)))
                    }
                    onDrop={
                      onRowDrop && ((event) => onRowDrop(event, publicRow(row)))
                    }
                    cells={row.getVisibleCells().map((cell) => {
                      const { listSlot, listLabel } = cell.column
                        .columnDef as InternalColumn<TData>;
                      return {
                        id: cell.column.id,
                        slot: listSlot,
                        label: listLabel,
                        content: (
                          <TableContent
                            context={cell.getContext()}
                            render={cell.column.columnDef.cell}
                          />
                        ),
                      };
                    })}
                  />
                ))}
              </ul>
            ) : (
              emptyState
            )}
          </div>
        ) : (
          <ScrollArea className="w-full [&_[data-slot=table-container]]:overflow-visible">
            <Table className="bg-card table-fixed">
              <TableHeader inert={selectedRowCount > 0}>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow
                    key={headerGroup.id}
                    className="group bg-card hover:bg-muted"
                  >
                    {headerGroup.headers.map((header) => (
                      <TableHead
                        key={header.id}
                        style={
                          {
                            "--column-width": `${header.column.getSize()}px`,
                            "--column-offset": `${header.column.getIsPinned() === "end" ? header.column.getAfter("end") : header.column.getStart("start")}px`,
                          } as CSSProperties
                        }
                        className={twMerge(
                          "bg-card group-hover:bg-muted whitespace-normal",
                          getColumnClassNames<TData>(header.column),
                        )}
                      >
                        {header.isPlaceholder ? null : (
                          <TableContent
                            context={header.getContext()}
                            render={header.column.columnDef.header}
                          />
                        )}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {rows.length ? (
                  rows.map((row) => (
                    <TableRow
                      key={row.id}
                      data-state={row.getIsSelected() ? "selected" : undefined}
                      className={twMerge(
                        "group bg-card hover:bg-muted",
                        onRowClick && "cursor-pointer",
                      )}
                      onDragOver={
                        onRowDragOver &&
                        ((event) => onRowDragOver(event, publicRow(row)))
                      }
                      onDrop={
                        onRowDrop &&
                        ((event) => onRowDrop(event, publicRow(row)))
                      }
                      {...(onRowClick
                        ? { onClick: () => onRowClick?.(publicRow(row)) }
                        : {})}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          style={
                            {
                              "--column-width": `${cell.column.getSize()}px`,
                              "--column-offset": `${cell.column.getIsPinned() === "end" ? cell.column.getAfter("end") : cell.column.getStart("start")}px`,
                            } as CSSProperties
                          }
                          className={twMerge(
                            "bg-card group-hover:bg-muted whitespace-normal",
                            getColumnClassNames<TData>(cell.column),
                          )}
                          onClick={
                            cell.column.id === "$actions"
                              ? (event) => event.stopPropagation()
                              : undefined
                          }
                        >
                          <TableContent
                            context={cell.getContext()}
                            render={cell.column.columnDef.cell}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      className="bg-card h-24 text-center"
                      colSpan={Math.max(
                        1,
                        table.getVisibleLeafColumns().length,
                      )}
                    >
                      {emptyState}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <ScrollBar className="z-10" orientation="horizontal" />
          </ScrollArea>
        )}
      </div>

      {pagination && (
        <div className="flex items-center justify-center">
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
        </div>
      )}
    </div>
  );
}
