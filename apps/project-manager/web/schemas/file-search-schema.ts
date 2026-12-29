import { z } from "zod";
import { OrderDirection, WorkspaceFileOrderField } from "@/gql/graphql.js";
import {
  createCheckboxFilterItemSearchSchema,
  createFilterSchema,
} from "@/lib/graphql-connection.js";

import { columnSearchSchema } from "./list-columns.js";

export const filePresetFilters = {
  used: { used: { $eq: true } },
  unused: { used: { $eq: false } },
};

export const fileSearchSchema = z
  .object({
    viewId: z
      .enum(["all", "used", "unused"])
      .or(z.uuid().toLowerCase())
      .default("all")
      .catch("all"),
    columns: columnSearchSchema("WORKSPACE_FILE"),
    query: z.string().trim().optional(),
    filter: createFilterSchema({
      used: createCheckboxFilterItemSearchSchema(),
    }),
    orderBy: z
      .object({
        field: z.enum(WorkspaceFileOrderField),
        direction: z.enum(OrderDirection),
      })
      .default({ field: "CREATED_AT", direction: "DESC" }),
  })
  .transform(({ viewId, filter, ...search }) => ({
    ...search,
    viewId,
    // Preserve explicit edits, including an empty filter after removing a tag.
    filter:
      filter ??
      (viewId === "used" || viewId === "unused"
        ? filePresetFilters[viewId]
        : undefined),
  }));
