import { z } from "zod";
import {
  createFilterSchema,
  createSelectFilterItemSearchSchema,
} from "@/lib/graphql-connection.js";
import { OrderDirection, ProjectOrderField } from "@/gql/graphql.js";

const ids = createSelectFilterItemSearchSchema(z.uuid());
export const projectSearchSchema = z.object({
  view: z.enum(["active", "archive", "trash"]).optional(),
  query: z.string().trim().max(240).optional().catch(undefined),
  filter: createFilterSchema({ status_id: ids, label_id: ids }),
  orderBy: z
    .object({
      field: z.enum(ProjectOrderField),
      direction: z.enum(OrderDirection),
    })
    .default({ field: "NAME", direction: "ASC" }),
});
