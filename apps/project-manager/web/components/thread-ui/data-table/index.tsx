"use client";

import { useTable } from "@tanstack/react-table";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { twMerge } from "tailwind-variants";
import { Empty } from "@/components/thread-ui/empty/index.js";
import {
  ScrollArea,
  ScrollBar,
} from "@/components/thread-ui/scroll-area/index.js";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/thread-ui/table/index.js";
import { SelectionBar } from "./selection-bar.js";
import { DataTableFooter } from "./footer.js";
import { DataListRow, useListLayout } from "./list.js";
import { features, publicRow, useTableColumns } from "./use-table-columns.js";
import type { DataTableProps } from "./types.js";
import type { CSSProperties, ReactNode } from "react";
import type { Column, RowSelectionState } from "@tanstack/react-table";
import type { InternalColumn } from "./use-table-columns.js";

export type * from "./types.js";
export { DataTablePagination } from "./footer.js";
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

function getColumnOffset<TData extends object>(
  column: Column<typeof features, TData>,
) {
  return column.getIsPinned() === "end"
    ? column.getAfter("end")
    : column.getStart("start");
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
  rowSelection: RowSelectionState;
  allRowsSelected: boolean;
}

export function DataTable<TData extends object, TValue = unknown>({
  columns,
  data,
  locale,
  timeZone,
  summary,
  pagination,
  variant = "auto",
  bulkActions,
  isRowSelectable,
  empty,
  selectedRowIds,
  getRowSelectionLabel,
  onRowSelectionChange,
  onAllRowsSelectedChange,
  allRowsSelected: controlledAllRowsSelected,
  getRowId = defaultGetRowId,
  rowActions,
  onRowClick,
  onRowDragOver,
  onRowDrop,
}: DataTableProps<TData, TValue>) {
  const { t } = useTranslation("thread-ui");
  const isListLayout = useListLayout(variant);
  const isSelectionControlled = selectedRowIds !== undefined;
  const enableRowSelection =
    isSelectionControlled ||
    !!onRowSelectionChange ||
    typeof bulkActions === "function";
  const tableColumns = useTableColumns({
    columns,
    locale,
    timeZone,
    rowActions,
    getRowSelectionLabel,
    enableRowSelection,
  });
  const selectableRowIds = useMemo(
    () =>
      new Set(
        data.flatMap((row, index) =>
          !isRowSelectable || isRowSelectable(row)
            ? [getRowId(row, index)]
            : [],
        ),
      ),
    [data, getRowId, isRowSelectable],
  );
  const [selection, setSelection] = useState<SelectionState>({
    rowSelection: {},
    allRowsSelected: false,
  });
  const allRowsSelected =
    enableRowSelection &&
    (controlledAllRowsSelected ?? selection.allRowsSelected);
  const allPageRowsSelection = useMemo<RowSelectionState>(
    () => Object.fromEntries([...selectableRowIds].map((id) => [id, true])),
    [selectableRowIds],
  );
  // A disabled, already applied choice stays checked but is never a batch target.
  const controlledRowSelection = useMemo(() => {
    if (selectedRowIds === undefined) return;
    const ids = new Set(selectedRowIds);
    return Object.fromEntries(
      data.flatMap((row, index) => {
        const id = getRowId(row, index);
        return ids.has(id) ? [[id, true] as const] : [];
      }),
    );
  }, [selectedRowIds, data, getRowId]);
  const rowSelection = allRowsSelected
    ? allPageRowsSelection
    : (controlledRowSelection ?? selection.rowSelection);
  const selectedRowCount = Object.keys(rowSelection).filter((id) =>
    selectableRowIds.has(id),
  ).length;
  const showSelectionBar =
    enableRowSelection &&
    (!isSelectionControlled || bulkActions != null) &&
    (allRowsSelected || selectedRowCount > 0);

  // Discard the old page selection only when the owner accepts all results.
  // On exit, keep any remaining rows from the user's edit on the current page.
  const localSelectedRowIds = Object.keys(selection.rowSelection);
  const resetPage =
    !enableRowSelection || (allRowsSelected && !selection.allRowsSelected);
  if (
    allRowsSelected !== selection.allRowsSelected ||
    (resetPage && localSelectedRowIds.length) ||
    localSelectedRowIds.some((id) => !selectableRowIds.has(id))
  ) {
    setSelection({
      rowSelection: resetPage
        ? {}
        : Object.fromEntries(
            localSelectedRowIds
              .filter((id) => selectableRowIds.has(id))
              .map((id) => [id, true]),
          ),
      allRowsSelected,
    });
  }

  const changeSelection = useCallback(
    (nextRowSelection: RowSelectionState, nextAllRowsSelected = false) => {
      if (isSelectionControlled) {
        const next = nextAllRowsSelected
          ? allPageRowsSelection
          : nextRowSelection;
        onRowSelectionChange?.(
          data.filter((row, index) => {
            const id = getRowId(row, index);
            return selectableRowIds.has(id) && next[id] === true;
          }),
        );
      }
      if (!nextAllRowsSelected || controlledAllRowsSelected === undefined) {
        setSelection({
          rowSelection:
            isSelectionControlled || nextAllRowsSelected
              ? {}
              : nextRowSelection,
          allRowsSelected: controlledAllRowsSelected ?? nextAllRowsSelected,
        });
      }
      if (nextAllRowsSelected !== allRowsSelected)
        onAllRowsSelectedChange?.(nextAllRowsSelected);
    },
    [
      isSelectionControlled,
      controlledAllRowsSelected,
      allRowsSelected,
      onAllRowsSelectedChange,
      onRowSelectionChange,
      allPageRowsSelection,
      data,
      getRowId,
      selectableRowIds,
    ],
  );

  // A row edit exits all-results mode with only the remaining page selection.
  const handleRowSelectionChange = useCallback(
    (
      update:
        | RowSelectionState
        | ((previous: RowSelectionState) => RowSelectionState),
    ) => {
      const next = typeof update === "function" ? update(rowSelection) : update;
      changeSelection(
        Object.fromEntries(
          Object.entries(next).filter(
            ([id, selected]) => selected && selectableRowIds.has(id),
          ),
        ),
      );
    },
    [changeSelection, selectableRowIds, rowSelection],
  );

  const onRowSelectionChangeRef = useRef(onRowSelectionChange);
  useEffect(() => {
    onRowSelectionChangeRef.current = onRowSelectionChange;
  }, [onRowSelectionChange]);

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
    enableRowSelection: isRowSelectable
      ? (row) => isRowSelectable(row.original)
      : true,
    onRowSelectionChange: handleRowSelectionChange,
  });

  const lastSelectedRows = useRef<Array<TData> | undefined>(undefined);
  useEffect(() => {
    if (isSelectionControlled) return;
    const selectedRows = table
      .getSelectedRowModel()
      .rows.map((row) => row.original);
    const previous = lastSelectedRows.current;
    if (
      !previous ||
      previous.length !== selectedRows.length ||
      selectedRows.some((row, index) => row !== previous[index])
    ) {
      lastSelectedRows.current = selectedRows;
      onRowSelectionChangeRef.current?.(selectedRows);
    }
  }, [isSelectionControlled, rowSelection, data, table]);

  const emptyState = empty ?? (
    <Empty
      description={t("dataTable.emptyDescription")}
      title={t("dataTable.emptyTitle")}
    />
  );
  const rows = table.getRowModel().rows;
  function getRowClickHandler(row: (typeof rows)[number]) {
    if (onRowClick) return () => onRowClick(publicRow(row));
    if (isSelectionControlled && onRowSelectionChange && row.getCanSelect())
      return () => row.toggleSelected();
  }
  function setPageSelected(selected: boolean) {
    changeSelection(selected ? allPageRowsSelection : {});
  }
  return (
    <div
      className={twMerge(
        "flex min-w-0 flex-col gap-2",
        isListLayout && showSelectionBar && "pb-16",
      )}
    >
      <div className="relative min-w-0 overflow-hidden rounded-md">
        {showSelectionBar && (
          <SelectionBar
            isListLayout={isListLayout}
            selectedRowCount={selectedRowCount}
            selectableRowCount={selectableRowIds.size}
            allRowsSelected={allRowsSelected}
            onPageSelectionChange={setPageSelected}
            onSelectAll={
              onAllRowsSelectedChange
                ? () => changeSelection({}, true)
                : undefined
            }
          >
            {typeof bulkActions === "function"
              ? bulkActions({
                  selectedRows: table
                    .getSelectedRowModel()
                    .rows.filter((row) => row.getCanSelect())
                    .map((row) => row.original),
                  isListLayout,
                  allRowsSelected,
                  clearSelection: () => setPageSelected(false),
                })
              : bulkActions}
          </SelectionBar>
        )}
        {isListLayout ? (
          <div data-slot="data-table-list" className="bg-card">
            {rows.length ? (
              <ul className="divide-y">
                {rows.map((row) => (
                  <DataListRow
                    key={row.id}
                    selected={row.getIsSelected()}
                    onClick={getRowClickHandler(row)}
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
              <TableHeader inert={showSelectionBar}>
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
                            "--column-offset": `${getColumnOffset(header.column)}px`,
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
                        getRowClickHandler(row) && "cursor-pointer",
                      )}
                      onDragOver={
                        onRowDragOver &&
                        ((event) => onRowDragOver(event, publicRow(row)))
                      }
                      onDrop={
                        onRowDrop &&
                        ((event) => onRowDrop(event, publicRow(row)))
                      }
                      onClick={getRowClickHandler(row)}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          style={
                            {
                              "--column-width": `${cell.column.getSize()}px`,
                              "--column-offset": `${getColumnOffset(cell.column)}px`,
                            } as CSSProperties
                          }
                          className={twMerge(
                            "bg-card group-hover:bg-muted group-data-[state=selected]:bg-muted whitespace-normal",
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

      <DataTableFooter summary={summary} pagination={pagination} />
    </div>
  );
}
