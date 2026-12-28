import { isEqual } from "lodash-es";
import { readViewColumns } from "@/schemas/list-columns.js";
import { issueSearchSchema } from "@/schemas/issue-search-schema.js";
import { projectSearchSchema } from "@/schemas/project-search-schema.js";
import type { DataFilterValue } from "@/components/thread-ui/data-filter/index.js";
import type { WorkspaceListViewFragment } from "@/gql/graphql.js";

export type ListResource = "ISSUE" | "PROJECT";

// Priorities are select keys in the URL, but numbers in IssueFilter.
function mapPriority(
  filter: Record<string, unknown>,
  convert: (value: unknown) => unknown,
) {
  const priority = filter.priority;
  if (Array.isArray(priority))
    return { ...filter, priority: priority.map(convert) };
  if (priority && typeof priority === "object") {
    for (const op of ["$in", "$nin"]) {
      const values = Reflect.get(priority, op);
      if (Array.isArray(values))
        return {
          ...filter,
          priority: { ...priority, [op]: values.map(convert) },
        };
    }
  }
  return filter;
}

export function issueFilter(filter: Record<string, unknown>) {
  return mapPriority(filter, Number);
}

export function viewDefinition(resource: ListResource, value: DataFilterValue) {
  return {
    columns: value.columns ?? null,
    query: value.query.trim() || null,
    filter: resource === "ISSUE" ? issueFilter(value.filter) : value.filter,
    orderBy: value.orderBy,
  };
}

export function viewValue(
  resource: ListResource,
  definition?: WorkspaceListViewFragment["definition"],
  defaults?: Array<string>,
): DataFilterValue | undefined {
  const schema = resource === "ISSUE" ? issueSearchSchema : projectSearchSchema;
  const raw = definition?.filter ?? {};
  const filter = resource === "ISSUE" ? mapPriority(raw, String) : raw;
  const query = definition?.query?.trim() ?? "";
  const order = definition?.orderBy;
  const parsed = schema.safeParse({
    query,
    filter,
    orderBy: order
      ? { field: order.field, direction: order.direction }
      : undefined,
  });
  // Route schemas intentionally discard invalid URL parameters. Never silently
  // broaden a saved view or overwrite a definition this editor cannot express.
  if (
    !parsed.success ||
    parsed.data.query !== query ||
    !isEqual(parsed.data.filter ?? {}, filter)
  )
    return undefined;
  const columns = definition?.columns
    ? readViewColumns(resource, definition.columns)
    : defaults;
  return {
    query,
    filter,
    orderBy: parsed.data.orderBy,
    ...(columns && { columns }),
  };
}
