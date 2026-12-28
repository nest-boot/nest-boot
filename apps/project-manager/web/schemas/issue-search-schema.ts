import { z } from "zod";
import { createSelectFilterItemSearchSchema } from "@/lib/graphql-connection.js";
import { createListViewSearchSchema } from "./list-view-search.js";

const ids = createSelectFilterItemSearchSchema(z.uuid());
export const issueSearchSchema = createListViewSearchSchema(
  "ISSUE",
  {
    status_id: ids,
    assignee_id: ids,
    cycle_id: ids,
    project_id: ids,
    label_id: ids,
    label_group_id: ids,
    priority: createSelectFilterItemSearchSchema(z.enum(["0", "1", "2", "3"])),
  },
  z
    .object({
      field: z.enum([
        "NUMBER",
        "POSITION",
        "PRIORITY",
        "ESTIMATE",
        "DUE_DATE",
        "UPDATED_AT",
        "CREATED_AT",
      ]),
      direction: z.enum(["ASC", "DESC"]),
    })
    .default({ field: "NUMBER", direction: "DESC" }),
);
