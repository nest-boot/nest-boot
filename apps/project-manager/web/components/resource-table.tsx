import { useTranslation } from "react-i18next";
import { DataFilter } from "./thread-ui/data-filter/index.js";
import { DataTable } from "./thread-ui/data-table/index.js";
import { ListEmpty, ListReadError, QueryLoading } from "./query-feedback.js";
import type { useDataView } from "@/hooks/use-data-view.js";
import type { DataFilterProps } from "./thread-ui/data-filter/index.js";
import type { DataTableProps } from "./thread-ui/data-table/index.js";
import type { ComponentType, ReactNode } from "react";

type ResourceView<Row extends object> = Pick<
  ReturnType<typeof useDataView<Row>>,
  | "filterProps"
  | "tableProps"
  | "filtered"
  | "loading"
  | "initialLoading"
  | "error"
  | "retry"
> & { feedback?: ReactNode };

export type ResourceTableProps<Row extends object> = Pick<
  DataTableProps<Row>,
  "rowActions" | "onRowClick" | "onRowDragOver" | "onRowDrop" | "getRowId"
> & {
  view: ResourceView<Row>;
  empty: ReactNode;
  feedback?: ReactNode;
  Filter?: ComponentType<{ filterProps: DataFilterProps }>;
};

/** Keep the filter mounted during reloads so it retains focus and pending input. */
export function ResourceTable<Row extends object>({
  view,
  empty,
  feedback,
  Filter,
  renderBody,
  filterSize,
  ...actions
}: ResourceTableProps<Row> & {
  filterSize?: DataFilterProps["size"];
  renderBody?: (body: ReactNode) => ReactNode;
}) {
  const { i18n } = useTranslation();
  const body = view.error ? (
    <ListReadError error={view.error} retry={view.retry} />
  ) : view.initialLoading ? (
    <QueryLoading />
  ) : (
    <div aria-busy={view.loading} inert={view.loading}>
      <DataTable
        locale={i18n.resolvedLanguage}
        {...view.tableProps}
        {...actions}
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
