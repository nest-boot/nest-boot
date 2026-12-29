import { useApolloClient } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { map } from "rxjs";
import { isEqual } from "lodash-es";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { ListReadError } from "@/components/query-feedback.js";
import { getNextSearch, getPreviousSearch } from "@/lib/graphql-connection.js";
import { columnDefaults } from "@/hooks/data-view-columns.js";
import { useDataView } from "@/hooks/use-data-view.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";
import { hasListConditions, viewScope } from "@/schemas/list-view-search.js";
import { useLabelView } from "../components/label-view.js";
import { issueFilter, viewDefinition } from "../components/saved-view-value.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import {
  connectionOptions,
  connectionPage,
} from "./use-workspace-connection.js";
import { useWorkspaceViews } from "./use-workspace-views.js";
import type { Connection, RequestOptions } from "./use-workspace-connection.js";
import type { Observable } from "rxjs";
import type { DefaultValidator } from "@tanstack/react-router";
import type { z } from "zod";
import type { DataViewCount } from "@/hooks/use-data-view.js";
import type {
  DataFilterProps,
  DataFilterSortValue,
  DataFilterValue,
} from "@/components/thread-ui/data-filter/index.js";
import type { DataTableProps } from "@/components/thread-ui/data-table/index.js";
import type { DisplayGroup } from "../components/label-view.js";
import type { ListResource } from "../components/saved-view-value.js";

type Search = {
  first?: number;
  last?: number;
  after?: string;
  before?: string;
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
  useNavigate: () => (options: {
    replace: boolean;
    search: NoInfer<S>;
  }) => void;
};
type Variables = {
  includeArchived: boolean;
  includeTrashed: boolean;
  filter: Record<string, unknown> | null;
  query: string | null;
};
const resourceKeys = {
  ISSUE: "issues",
  PROJECT: "projects",
  TRIAGE: "triage",
  WORKSPACE_FILE: "files",
  AGENT_SKILL: "agent-skills",
} satisfies Record<ListResource, string>;

type Options<S extends Search, Row extends object, Meta> = Pick<
  DataFilterProps,
  "filters" | "sort" | "search"
> & {
  resource: ListResource;
  presets?: Parameters<typeof useWorkspaceViews>[0]["presets"];
  urlPagination?: boolean;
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
    search: S,
  ) => Promise<Connection<Row, Meta>> | Observable<Connection<Row, Meta>>;
  requestCount?: (
    client: ReturnType<typeof useApolloClient>,
    options: RequestOptions<Variables>,
  ) => Promise<DataViewCount>;
  requestKey?: unknown;
  normalizeOrder?: (orderBy: S["orderBy"]) => S["orderBy"];
};

export function useWorkspaceDataView<
  S extends Search,
  Row extends object,
  Meta = unknown,
>(options: Options<S, Row, Meta>) {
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
  const key = [useAuthUserContext().id, workspace.id, resourceKeys[resource]];
  const { search: stored, setSearch } = useStoredResourceSearch({
    key,
    searchSchema: schema,
    search: routeSearch,
  });
  const search = stored ?? routeSearch;
  const scope = viewScope(search.filter);
  const subject = issues
    ? "IssueLabel"
    : resource === "PROJECT"
      ? "ProjectLabel"
      : undefined;
  const labels = useLabelView(subject, search);
  const { withLabels } = labels;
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

  function visit(input: unknown, replace = true) {
    const nextSearch = schema.parse(input);
    // A detail link can open before a column or cursor change commits.
    setSearch(nextSearch);
    options.onSearchChange?.();
    return navigate({ replace, search: nextSearch });
  }
  const { first, last, before, after } = search;
  const urlPage = options.urlPagination
    ? { first, last, before, after }
    : undefined;
  function apply(next: DataFilterValue, viewId: string) {
    const label = next.columns?.find((id) => id.startsWith("label:"));
    const sameList =
      viewId === search.viewId &&
      next.query === value.query &&
      isEqual(next.filter, value.filter) &&
      isEqual(next.orderBy, value.orderBy);
    void visit({
      ...(sameList && urlPage),
      viewId,
      query: next.query.trim() || undefined,
      // An explicit empty filter overrides the file or queue preset in the URL.
      filter:
        Object.keys(next.filter).length ||
        resource === "WORKSPACE_FILE" ||
        resource === "TRIAGE"
          ? next.filter
          : undefined,
      orderBy: next.orderBy,
      columns: next.columns?.map((id) => (id === label ? "labelColumn" : id)),
      labelColumn: label?.slice(6),
    });
  }
  const { views, feedback, hasConditions } = useWorkspaceViews({
    presets: options.presets,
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
    return connectionOptions(workspace.slug, signal, {
      query: value.query || null,
      filter: Object.keys(value.filter).length
        ? issues
          ? issueFilter(value.filter)
          : value.filter
        : null,
      includeArchived: scope === "archive",
      includeTrashed: scope === "trash",
    });
  }
  const saved = views?.items?.find(
    (item) => !item.disabled && item.id === search.viewId,
  );
  const { query, filter } = viewDefinition(resource, value);
  const sameView =
    saved &&
    saved.value.query === value.query &&
    isEqual(saved.value.filter, value.filter);
  // Never send a preset id or apply the stored criteria over an edited view.
  const matching = {
    key: JSON.stringify([key, search.viewId, query, filter, orderBy]),
    client,
    workspace: workspace.slug,
    variables: {
      ...(sameView ? { customViewId: saved.id } : { query, filter }),
      ...(!query && !Object.keys(filter).length
        ? { filter: { id: { $ne: null } } }
        : {}),
    },
  };
  const toPage = connectionPage<Row, Meta>;
  const view = useDataView<Row, Meta>({
    pageKey: urlPage,
    pageSize: first ?? last,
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
    request: ({ first, after, signal }) => {
      const params = requestOptions(signal);
      const result = options.request(
        client,
        {
          ...params,
          variables: { ...params.variables, first, after, orderBy, withLabels },
        },
        search,
      );
      return "subscribe" in result
        ? result.pipe(map(toPage))
        : result.then(toPage);
    },
    requestCount:
      requestCount &&
      (({ signal }) => requestCount(client, requestOptions(signal))),
  });
  const info = view.pageInfo;
  let pagination = view.pagination;
  if (urlPage && info) {
    const page = { ...info, hasPreviousPage: !!info.hasPreviousPage };
    pagination =
      page.hasPreviousPage || page.hasNextPage
        ? {
            hasPreviousPage: page.hasPreviousPage && !view.loading,
            hasNextPage: page.hasNextPage && !view.loading,
            onPreviousPage: () =>
              void visit(getPreviousSearch(search, page), false),
            onNextPage: () => void visit(getNextSearch(search, page), false),
          }
        : undefined;
  }
  async function refresh({ firstPage = false } = {}) {
    if (firstPage && urlPage && (after || last)) {
      await visit({
        ...search,
        first: first ?? last,
        after: undefined,
        last: undefined,
        before: undefined,
      });
      return;
    }
    await view.refresh({ firstPage });
  }
  const summary = view.countError ? (
    <ListReadError error={view.countError} retry={view.retryCount} />
  ) : view.count && (issues || resource === "PROJECT") ? (
    <WorkspaceListCount resource={resource} count={view.count} />
  ) : undefined;
  return {
    ...view,
    matching,
    refresh,
    visit,
    routeSearch: search,
    pagination,
    tableProps: { ...view.tableProps, summary, pagination },
    scope,
    filtered:
      issues || resource === "PROJECT"
        ? hasListConditions(value)
        : hasConditions,
    feedback,
    labelError: labels.error,
  };
}

function WorkspaceListCount({
  resource,
  count,
}: {
  resource: Extract<ListResource, "ISSUE" | "PROJECT">;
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
