import { isEqual } from "lodash-es";
import { readViewColumns } from "@/schemas/list-columns.js";
import { fileSearchSchema } from "@/schemas/file-search-schema.js";
import { issueSearchSchema } from "@/schemas/issue-search-schema.js";
import { projectSearchSchema } from "@/schemas/project-search-schema.js";
import {
  skillQuery,
  skillSearchSchema,
} from "@/schemas/skill-search-schema.js";
import { triageSearchSchema } from "@/schemas/triage-search-schema.js";
import type { DataFilterValue } from "@/components/thread-ui/data-filter/index.js";
import type { WorkspaceListViewFragment } from "@/gql/graphql.js";

const schemas = {
  ISSUE: issueSearchSchema,
  PROJECT: projectSearchSchema,
  AGENT_SKILL: skillSearchSchema,
  TRIAGE: triageSearchSchema,
  WORKSPACE_FILE: fileSearchSchema,
};
export type ListResource = keyof typeof schemas;

function skillText(query: string) {
  if (!query) return "";
  try {
    const prefix: unknown = JSON.parse(query);
    if (typeof prefix === "string" && prefix.endsWith("*"))
      return prefix.slice(0, -1);
  } catch {
    // Only quoted prefix queries can be edited by the skills search field.
  }
  return undefined;
}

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
    query:
      (resource === "AGENT_SKILL"
        ? skillQuery(value.query)
        : value.query.trim()) || null,
    filter:
      resource === "ISSUE" || resource === "TRIAGE"
        ? issueFilter(value.filter)
        : value.filter,
    orderBy: value.orderBy,
  };
}

export function viewValue(
  resource: ListResource,
  definition?: WorkspaceListViewFragment["definition"],
  defaults?: Array<string>,
): DataFilterValue | undefined {
  const schema = schemas[resource];
  const raw = definition?.filter ?? {};
  const filter =
    resource === "ISSUE" || resource === "TRIAGE"
      ? mapPriority(raw, String)
      : raw;
  const expression = definition?.query?.trim() ?? "";
  const query = resource === "AGENT_SKILL" ? skillText(expression) : expression;
  if (query === undefined) return undefined;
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
