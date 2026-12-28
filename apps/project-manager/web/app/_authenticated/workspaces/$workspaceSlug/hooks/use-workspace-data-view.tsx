import { useApolloClient } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { ListReadError } from "@/components/query-feedback.js";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { useAbility } from "@/contexts/ability-context.js";
import { columnDefaults } from "@/hooks/data-view-columns.js";
import { useDataView } from "@/hooks/use-data-view.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";
import { hasListConditions, viewScope } from "@/schemas/list-view-search.js";
import { useLabelView } from "../components/label-view.js";
import { issueFilter } from "../components/saved-view-value.js";
import { workspaceRequest } from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { useWorkspaceViews } from "./use-workspace-views.js";
import type { DefaultValidator } from "@tanstack/react-router";
import type { z } from "zod";
import type { DataViewCount, DataViewPage } from "@/hooks/use-data-view.js";
import type {
  DataFilterProps,
  DataFilterSortValue,
  DataFilterValue,
} from "@/components/thread-ui/data-filter/index.js";
import type { DataTableProps } from "@/components/thread-ui/data-table/index.js";
import type { DisplayGroup } from "../components/label-view.js";
import type { ListResource } from "../components/saved-view-value.js";

type Search = {
  query?: string;
  filter?: Record<string, unknown>;
  orderBy: DataFilterSortValue;
  viewId: string;
  labelColumn?: string;
  columns?: Array<string>;
};
type ListRoute<S extends Search> = {
  options: { validateSearch?: z.ZodType<S> | DefaultValidator };
  useSearch: () => NoInfer<S>;
  useNavigate: () => (options: { replace: true; search: NoInfer<S> }) => void;
};
type Variables = {
  includeArchived: boolean;
  includeTrashed: boolean;
  filter: Record<string, unknown> | null;
  query: string | null;
};
type RequestOptions<V> = {
  variables: V;
  context: ReturnType<typeof workspaceRequest> & {
    queryDeduplication: boolean;
    fetchOptions: { signal: AbortSignal };
  };
  fetchPolicy: "no-cache";
};

type Options<S extends Search, Row extends object> = Pick<
  DataFilterProps,
  "filters" | "sort" | "search"
> & {
  resource: ListResource;
  route: ListRoute<S>;
  onSearchChange?: () => void;
  viewsDisabled?: boolean;
  getColumns: (options: {
    column?: DisplayGroup;
    active: boolean;
  }) => DataTableProps<Row>["columns"];
  request: (
    client: ReturnType<typeof useApolloClient>,
    options: RequestOptions<
      Variables & {
        first: number;
        after: string | null;
        orderBy: S["orderBy"];
        withLabels: boolean;
      }
    >,
  ) => Promise<{
    edges: Array<{ node: Row }>;
    pageInfo: DataViewPage<Row>["pageInfo"];
    count?: DataViewCount;
  }>;
  requestCount?: (
    client: ReturnType<typeof useApolloClient>,
    options: RequestOptions<Variables>,
  ) => Promise<DataViewCount>;
  requestKey?: unknown;
  normalizeOrder?: (orderBy: S["orderBy"]) => S["orderBy"];
};

export function useWorkspaceDataView<S extends Search, Row extends object>(
  options: Options<S, Row>,
) {
  const { resource, route, filters, sort, viewsDisabled, requestCount } =
    options;
  const { validateSearch } = route.options;
  if (!validateSearch || !("safeParse" in validateSearch))
    throw new Error("A workspace list route requires a Zod search schema");
  const schema = validateSearch;
  const routeSearch = route.useSearch();
  const navigate = route.useNavigate();
  const workspace = useSelectedWorkspaceContext();
  const client = useApolloClient();
  const issues = resource === "ISSUE";
  const key = [
    useAuthUserContext().id,
    workspace.id,
    issues ? "issues" : "projects",
  ];
  const { search: stored, setSearch } = useStoredResourceSearch({
    key,
    searchSchema: schema,
    search: routeSearch,
  });
  const search = stored ?? routeSearch;
  const scope = viewScope(search.filter);
  const subject = issues ? "IssueLabel" : "ProjectLabel";
  const withLabels = useAbility().can("read", subject) && !!search.labelColumn;
  const labels = useLabelView(subject, search);
  const columns = options.getColumns({
    column: labels.column,
    active: scope === "active",
  });
  const labelId = search.labelColumn && "label:" + search.labelColumn;
  const columnChoice = labels.choice && {
    id: "labelColumn",
    label: labels.choice.label,
    value: labelId ?? "",
    options: labels.choice.options.map(({ label, value }) => ({
      label,
      value: value ? "label:" + value : "",
    })),
  };
  const defaults = columnDefaults(columns, columnChoice);
  const visible = (search.columns ?? defaults).flatMap((id) =>
    id === "labelColumn" ? (labelId ? [labelId] : []) : [id],
  );
  const orderBy = options.normalizeOrder?.(search.orderBy) ?? search.orderBy;
  const value = {
    query: search.query ?? "",
    filter: search.filter ?? {},
    orderBy,
    columns: visible,
  };

  function apply(next: DataFilterValue, viewId: string) {
    const label = next.columns?.find((id) => id.startsWith("label:"));
    const nextSearch = schema.parse({
      viewId,
      query: next.query.trim() || undefined,
      filter: Object.keys(next.filter).length ? next.filter : undefined,
      orderBy: next.orderBy,
      columns: next.columns?.map((id) => (id === label ? "labelColumn" : id)),
      labelColumn: label?.slice(6),
    });
    // Make rapid edits and detail navigation see the new state before routing finishes.
    setSearch(nextSearch);
    options.onSearchChange?.();
    void navigate({ replace: true, search: nextSearch });
  }
  const { views, feedback } = useWorkspaceViews({
    resource,
    value,
    defaults,
    filters,
    sort,
    viewsDisabled,
    viewId: search.viewId,
    onChange: apply,
  });
  function requestOptions(signal: AbortSignal): RequestOptions<Variables> {
    return {
      variables: {
        query: value.query || null,
        filter: Object.keys(value.filter).length
          ? issues
            ? issueFilter(value.filter)
            : value.filter
          : null,
        includeArchived: scope === "archive",
        includeTrashed: scope === "trash",
      },
      context: {
        ...workspaceRequest(workspace.slug),
        queryDeduplication: false,
        fetchOptions: { signal },
      },
      fetchPolicy: "no-cache",
    };
  }
  const view = useDataView<Row>({
    filters,
    sort,
    search: options.search,
    columns,
    columnChoice,
    views,
    value,
    scopeKey: key,
    requestKey: [withLabels, options.requestKey],
    onChange: (next) => apply(next, search.viewId),
    request: async ({ first, after, signal }) => {
      const params = requestOptions(signal);
      const { edges, pageInfo, count } = await options.request(client, {
        ...params,
        variables: { ...params.variables, first, after, orderBy, withLabels },
      });
      return { data: edges.map(({ node }) => node), pageInfo, count };
    },
    requestCount:
      requestCount &&
      (({ signal }) => requestCount(client, requestOptions(signal))),
  });
  const summary = view.countError ? (
    <ListReadError error={view.countError} retry={view.retryCount} />
  ) : view.count ? (
    <WorkspaceListCount resource={resource} count={view.count} />
  ) : undefined;
  return {
    ...view,
    tableProps: { ...view.tableProps, summary },
    scope,
    filtered: hasListConditions(value),
    feedback,
    labelError: labels.error,
  };
}

function WorkspaceListCount({
  resource,
  count,
}: {
  resource: ListResource;
  count: DataViewCount;
}) {
  const { t, i18n } = useTranslation(["issue", "project"]);
  const formatted = new Intl.NumberFormat(i18n.resolvedLanguage).format(
    count.count,
  );
  return (
    <p
      className="text-muted-foreground text-sm tabular-nums"
      aria-live="polite"
    >
      {resource === "ISSUE"
        ? count.precision === "AT_LEAST"
          ? t("issue:list.result_count_at_least", { formatted })
          : t("issue:list.result_count", { count: count.count, formatted })
        : count.precision === "AT_LEAST"
          ? t("project:list.result_count_at_least", { formatted })
          : t("project:list.result_count", { count: count.count, formatted })}
    </p>
  );
}
