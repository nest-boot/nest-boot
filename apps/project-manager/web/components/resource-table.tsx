import { useTranslation } from "react-i18next";
import { DataFilter } from "./thread-ui/data-filter/index.js";
import { DataTable } from "./thread-ui/data-table/index.js";
import { ListEmpty, ListReadError, QueryLoading } from "./query-feedback.js";
import { useResourceBulkActions } from "./resource-bulk-actions.js";
import type {
  MatchingTargets,
  ResourceBulkActions,
} from "./resource-bulk-actions.js";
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

interface TableOptions<Resource extends IdentifiableResource> {
  label?: string;
  empty: ReactNode;
  feedback?: ReactNode;
  Filter?: ComponentType<{ filterProps: DataFilterProps }>;
  filterSize?: DataFilterProps["size"];
  renderBody?: (body: ReactNode) => ReactNode;
  getResourceSelectionLabel?: (resource: Resource) => string;
  resourceActions?: (
    resource: Resource,
    index: number,
  ) => Array<ResourceAction>;
  onResourceClick?: (resource: Resource) => void;
  onResourceDragOver?: ResourceDragHandler<Resource>;
  onResourceDrop?: ResourceDragHandler<Resource>;
}

interface TableContentProps<
  Resource extends IdentifiableResource,
> extends TableOptions<Resource> {
  view: ResourceView<Resource>;
  pending?: boolean;
  selectedResourceIds?: ReadonlyArray<Resource["id"]>;
  onResourceSelectionChange?: (selectedResources: Array<Resource>) => void;
  isResourceSelectable?: (resource: Resource) => boolean;
  allResourcesSelected?: boolean;
  onAllResourcesSelectedChange?: (selected: boolean) => void;
  bulkActions?:
    | ReactNode
    | ((selection: ResourceSelection<Resource>) => ReactNode);
}

interface BulkTableProps<
  Resource extends IdentifiableResource,
> extends TableOptions<Resource> {
  view: ResourceView<Resource> & { matching?: MatchingTargets };
  bulkActions: ResourceBulkActions<Resource>;
}

export type ResourceTableProps<Resource extends IdentifiableResource> =
  | TableContentProps<Resource>
  | BulkTableProps<Resource>;

function hasBulkConfig<Resource extends IdentifiableResource>(
  props: ResourceTableProps<Resource>,
): props is BulkTableProps<Resource> {
  const { bulkActions } = props;
  return (
    !!bulkActions && typeof bulkActions === "object" && "actions" in bulkActions
  );
}

export function ResourceTable<Resource extends IdentifiableResource>(
  props: ResourceTableProps<Resource>,
) {
  return hasBulkConfig(props) ? (
    <BulkResourceTable {...props} />
  ) : (
    <ResourceTableContent {...props} />
  );
}

function BulkResourceTable<Resource extends IdentifiableResource>({
  view,
  bulkActions,
  ...props
}: BulkTableProps<Resource>) {
  const { pending, render, allResourcesSelected, setAllResourcesSelected } =
    useResourceBulkActions(
      bulkActions,
      view.refresh,
      view.matching?.key ?? view.selectionKey,
      view.matching,
    );
  const { data, pagination } = view.tableProps;
  const { canSelect } = bulkActions;
  const selectable = allResourcesSelected || !canSelect || data.some(canSelect);
  return (
    <ResourceTableContent
      {...props}
      view={view}
      pending={pending}
      bulkActions={selectable ? render : undefined}
      isResourceSelectable={canSelect}
      allResourcesSelected={allResourcesSelected}
      onAllResourcesSelectedChange={
        view.matching && (pagination || allResourcesSelected)
          ? setAllResourcesSelected
          : undefined
      }
    />
  );
}

/** Keep the filter mounted during reloads so it retains focus and pending input. */
function ResourceTableContent<Resource extends IdentifiableResource>({
  label,
  pending,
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
}: TableContentProps<Resource>) {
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
    <section
      aria-label={label}
      aria-busy={pending || view.initialLoading}
      inert={pending}
      className="min-w-0 space-y-3"
    >
      {Filter ? (
        <Filter filterProps={view.filterProps} />
      ) : (
        <DataFilter size={filterSize} {...view.filterProps} />
      )}
      {view.feedback}
      {feedback}
      {renderBody ? renderBody(body) : body}
    </section>
  );
}
