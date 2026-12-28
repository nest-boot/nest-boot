import { isEqual } from "lodash-es";
import { z } from "zod";
import { columnSearchSchema } from "./list-columns.js";

export const scopeFilters = {
  active: {},
  archive: { archived_at: { $ne: null } },
  trash: { trashed_at: { $ne: null } },
};

export function viewScope(filter?: Record<string, unknown>) {
  if (isEqual(filter?.trashed_at, scopeFilters.trash.trashed_at))
    return "trash";
  if (isEqual(filter?.archived_at, scopeFilters.archive.archived_at))
    return "archive";
  return "active";
}

// The preset's own predicate should not trigger "Clear filters" or the
// "No matches" empty state.
export function hasListConditions({
  query,
  filter,
}: {
  query: string;
  filter: Record<string, unknown>;
}) {
  const preset = scopeFilters[viewScope(filter)];
  return (
    !!query.trim() ||
    Object.keys(filter).some((key) => !Object.hasOwn(preset, key))
  );
}

const presetId = z.enum(["active", "archive", "trash"]);
function presetFilter(viewId?: string) {
  if (viewId === "archive" || viewId === "trash") return scopeFilters[viewId];
}

const present = z.strictObject({ $ne: z.null() }).optional();

export function createListViewSearchSchema<
  Fields extends z.ZodRawShape,
  Order extends z.ZodType,
>(resource: "ISSUE" | "PROJECT", fields: Fields, orderBy: Order) {
  return z
    .object({
      viewId: presetId.or(z.uuid().toLowerCase()).optional().catch(undefined),
      columns: columnSearchSchema(resource),
      labelColumn: z.uuid().optional().catch(undefined),
      query: z.string().trim().max(240).optional().catch(undefined),
      orderBy,
      filter: z
        .object({ ...fields, archived_at: present, trashed_at: present })
        .refine(
          (filter: Record<string, unknown>) =>
            !(filter.archived_at && filter.trashed_at),
          "Conflicting list scopes",
        )
        .optional(),
    })
    .transform(({ viewId, filter, ...search }) => {
      // An explicit filter wins. A bare preset link starts with its default filter.
      const current = filter ?? presetFilter(viewId);
      return {
        ...search,
        filter: current,
        viewId:
          viewId && !Object.hasOwn(scopeFilters, viewId)
            ? viewId
            : viewScope(current),
      };
    });
}
