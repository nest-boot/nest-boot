import { z } from "zod";
import { createSelectFilterItemSearchSchema } from "@/lib/graphql-connection.js";
import { OrderDirection, ProjectOrderField } from "@/gql/graphql.js";
import { createListViewSearchSchema } from "./list-view-search.js";

const ids = createSelectFilterItemSearchSchema(z.uuid());
export const projectSearchSchema = createListViewSearchSchema(
  "PROJECT",
  {
    status_id: ids,
    label_id: ids,
    label_group_id: ids,
  },
  z
    .object({
      field: z.enum(ProjectOrderField),
      direction: z.enum(OrderDirection),
    })
    .default({ field: "NAME", direction: "ASC" }),
);
