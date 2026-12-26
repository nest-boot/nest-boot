import { z } from "zod";
import { OrderDirection, WorkspaceFileOrderField } from "@/gql/graphql.js";
import {
  createCheckboxFilterItemSearchSchema,
  createFilterSchema,
} from "@/lib/graphql-connection.js";

export const fileSearchSchema = z.object({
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
});
