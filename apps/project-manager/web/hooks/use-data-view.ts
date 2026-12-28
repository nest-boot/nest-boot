import { useState } from "react";
import { dataViewColumns } from "./data-view-columns.js";
import { useDataRequest } from "./use-data-request.js";
import { useStableSearchValue } from "./use-stable-search-value.js";
import type { ColumnChoice } from "./data-view-columns.js";
import type {
  DataFilterProps,
  DataFilterValue,
} from "@/components/thread-ui/data-filter/index.js";
import type { DataTableProps } from "@/components/thread-ui/data-table/index.js";

export type DataViewCount = { count: number; precision: "EXACT" | "AT_LEAST" };
export type DataViewPage<Row> = {
  data: Array<Row>;
  pageInfo: { hasNextPage: boolean; endCursor?: string | null };
  count?: DataViewCount;
};

type Conditions = Pick<DataFilterValue, "filter" | "query"> & {
  signal: AbortSignal;
};
export type DataViewRequest = Conditions &
  Pick<DataFilterValue, "orderBy"> & {
    first: number;
    after: string | null;
  };

export interface DataViewOptions<Row extends object> extends Pick<
  DataFilterProps,
  "sort" | "views" | "search" | "value" | "onChange" | "defaultValue"
> {
  filters?: DataFilterProps["filters"];
  columns: DataTableProps<Row>["columns"];
  columnChoice?: ColumnChoice;
  pageSize?: number;
  /** Identity of the resource and user, independent of the current page. */
  scopeKey?: unknown;
  /** Extra page dependencies, e.g. conditional fields in the response. */
  requestKey?: unknown;
  request: (input: DataViewRequest) => Promise<DataViewPage<Row>>;
  requestCount?: (input: Conditions) => Promise<DataViewCount>;
}

export function useDataView<Row extends object>(options: DataViewOptions<Row>) {
  const {
    columns,
    columnChoice,
    filters = [],
    sort,
    views,
    search,
    scopeKey,
    requestKey,
    pageSize: first = 30,
    request,
    requestCount,
    defaultValue = { query: "", filter: {} },
  } = options;
  const [local, setLocal] = useState(defaultValue);
  const value = options.value ?? local;
  function setValue(next: DataFilterValue) {
    if (options.value === undefined) setLocal(next);
    options.onChange?.(next);
  }
  function reset() {
    const selected = [...(views?.presets ?? []), ...(views?.items ?? [])].find(
      (item) => item.id === views?.selectedId,
    );
    if (views && selected) views.onSelect(selected);
    else setValue(defaultValue);
  }
  const layout = dataViewColumns(
    columns,
    value.columns,
    (ids) => setValue({ ...value, columns: ids }),
    columnChoice,
  );

  const { query, filter, orderBy } = value;
  const conditions = { query, filter };
  const listKey = useStableSearchValue({
    scopeKey,
    ...conditions,
    orderBy,
    first,
    viewId: views?.selectedId,
  });
  const [cursor, setCursor] = useState<{
    key: typeof listKey;
    stack: Array<string>;
  }>({ key: listKey, stack: [] });
  const stack = cursor.key === listKey ? cursor.stack : [];
  const after: string | null = stack.at(-1) ?? null;
  const page = useDataRequest(
    { listKey, after, requestKey },
    ({ after }, signal) =>
      request({ ...conditions, orderBy, first, after, signal }),
  );
  const total = useDataRequest(
    { scopeKey, ...conditions },
    requestCount && ((_, signal) => requestCount({ ...conditions, signal })),
  );

  const info = page.data?.pageInfo;
  const next = info?.hasNextPage && info.endCursor;
  const pagination =
    !next && !after
      ? undefined
      : {
          hasPreviousPage: !!after,
          hasNextPage: !!next,
          onPreviousPage: () =>
            setCursor({ key: listKey, stack: stack.slice(0, -1) }),
          onNextPage: () => {
            if (next) setCursor({ key: listKey, stack: [...stack, next] });
          },
        };

  async function refresh({ firstPage = false } = {}) {
    if (firstPage) setCursor({ key: listKey, stack: [] });
    await Promise.all([
      firstPage ? page.reloadWith({ after: null }) : page.reload(),
      total.reload(),
    ]);
  }
  const data = page.data?.data ?? [];
  const filterProps: DataFilterProps = {
    filters,
    sort,
    search,
    views,
    value,
    columns: layout.controls,
    onChange: setValue,
    loading: page.loading,
  };
  const tableProps: DataTableProps<Row> = {
    columns: layout.columns,
    data,
    pagination,
  };
  return {
    value,
    setValue,
    reset,
    refresh,
    data,
    pagination,
    filterProps,
    tableProps,
    visibleColumns: layout.visibleColumns,
    count: total.data ?? page.data?.count,
    countError: total.error,
    countLoading: total.loading,
    retryCount: total.reload,
    loading: page.loading,
    error: page.error,
    retry: page.reload,
  };
}
