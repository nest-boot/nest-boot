import { useTranslation } from "react-i18next";
import { DataFilter } from "./thread-ui/data-filter/index.js";
import { DataTable } from "./thread-ui/data-table/index.js";
import { ListEmpty, ListReadError, QueryLoading } from "./query-feedback.js";
import type { useDataView } from "@/hooks/use-data-view.js";
import type { DataFilterProps } from "./thread-ui/data-filter/index.js";
import type { DataTableProps } from "./thread-ui/data-table/index.js";
import type { ComponentType, DragEvent, ReactElement, ReactNode } from "react";

export interface IdentifiableResource {
  id: string | number;
}

type ResourceView<Resource extends IdentifiableResource> = Pick<
  ReturnType<typeof useDataView<Resource>>,
  | "refresh"
  | "selectionKey"
  | "filterProps"
  | "filtered"
  | "loading"
  | "initialLoading"
  | "error"
  | "retry"
> & {
  tableProps: Pick<
    DataTableProps<Resource>,
    "data" | "columns" | "pagination" | "summary"
  >;
  feedback?: ReactNode;
};

export interface ResourceAction {
  label: string;
  disabled?: boolean;
  icon?: ReactElement;
  onClick: () => void | Promise<void>;
}

export interface ResourceSelection<Resource> {
  /** Selected resources on the current page, even when all pages are selected. */
  selectedResources: Array<Resource>;
  allResourcesSelected: boolean;
  /** True when the table is rendered as a list. */
  isListLayout: boolean;
  clearSelection: () => void;
}

type ResourceDragHandler<Resource> = (
  event: DragEvent<HTMLTableRowElement | HTMLLIElement>,
  resource: Resource,
) => void;

export interface ResourceTableProps<Resource extends IdentifiableResource> {
  resourceActions?: (
    resource: Resource,
    index: number,
  ) => Array<ResourceAction>;
  onResourceClick?: (resource: Resource) => void;
  onResourceDragOver?: ResourceDragHandler<Resource>;
  onResourceDrop?: ResourceDragHandler<Resource>;
  selectedResourceIds?: ReadonlyArray<Resource["id"]>;
  onResourceSelectionChange?: (selectedResources: Array<Resource>) => void;
  getResourceSelectionLabel?: (resource: Resource) => string;
  isResourceSelectable?: (resource: Resource) => boolean;
  allResourcesSelected?: boolean;
  onAllResourcesSelectedChange?: (selected: boolean) => void;
  bulkActions?:
    | ReactNode
    | ((selection: ResourceSelection<Resource>) => ReactNode);
  view: ResourceView<Resource>;
  empty: ReactNode;
  feedback?: ReactNode;
  Filter?: ComponentType<{ filterProps: DataFilterProps }>;
}

/** Keep the filter mounted during reloads so it retains focus and pending input. */
export function ResourceTable<Resource extends IdentifiableResource>({
  view,
  empty,
  feedback,
  Filter,
  renderBody,
  filterSize,
  resourceActions,
  onResourceClick,
  onResourceDragOver,
  onResourceDrop,
  selectedResourceIds,
  onResourceSelectionChange,
  getResourceSelectionLabel,
  isResourceSelectable,
  allResourcesSelected,
  onAllResourcesSelectedChange,
  bulkActions,
}: ResourceTableProps<Resource> & {
  filterSize?: DataFilterProps["size"];
  renderBody?: (body: ReactNode) => ReactNode;
}) {
  const { i18n } = useTranslation();
  const { data, columns, pagination, summary } = view.tableProps;
  const body = view.error ? (
    <ListReadError error={view.error} retry={view.retry} />
  ) : view.initialLoading ? (
    <QueryLoading />
  ) : (
    <div aria-busy={view.loading} inert={view.loading}>
      <DataTable
        key={bulkActions ? view.selectionKey : undefined}
        locale={i18n.resolvedLanguage}
        data={data}
        columns={columns}
        pagination={pagination}
        summary={summary}
        rowActions={
          resourceActions &&
          (({ original, index }) => resourceActions(original, index))
        }
        onRowClick={
          onResourceClick && (({ original }) => onResourceClick(original))
        }
        onRowDragOver={
          onResourceDragOver &&
          ((event, { original }) => onResourceDragOver(event, original))
        }
        onRowDrop={
          onResourceDrop &&
          ((event, { original }) => onResourceDrop(event, original))
        }
        selectedRowIds={selectedResourceIds?.map(String)}
        onRowSelectionChange={onResourceSelectionChange}
        getRowSelectionLabel={getResourceSelectionLabel}
        isRowSelectable={isResourceSelectable}
        allRowsSelected={allResourcesSelected}
        onAllRowsSelectedChange={onAllResourcesSelectedChange}
        bulkActions={
          typeof bulkActions === "function"
            ? ({
                selectedRows,
                allRowsSelected,
                isListLayout,
                clearSelection,
              }) =>
                bulkActions({
                  selectedResources: selectedRows,
                  allResourcesSelected: allRowsSelected,
                  isListLayout,
                  clearSelection,
                })
            : bulkActions
        }
        empty={
          typeof empty === "string" ? (
            <ListEmpty filtered={view.filtered} title={empty} />
          ) : (
            empty
          )
        }
      />
    </div>
  );
  return (
    <>
      {Filter ? (
        <Filter filterProps={view.filterProps} />
      ) : (
        <DataFilter size={filterSize} {...view.filterProps} />
      )}
      {view.feedback}
      {feedback}
      {renderBody ? renderBody(body) : body}
    </>
  );
}
