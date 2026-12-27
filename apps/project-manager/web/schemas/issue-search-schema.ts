import { z } from "zod";
import {
  createFilterSchema,
  createSelectFilterItemSearchSchema,
} from "@/lib/graphql-connection.js";

const ids = createSelectFilterItemSearchSchema(z.uuid());
export const issueSearchSchema = z.object({
  labelColumn: z.uuid().optional().catch(undefined),
  groupByLabel: z.uuid().optional().catch(undefined),
  view: z.enum(["ACTIVE", "ARCHIVED", "DELETED"]).optional(),
  query: z.string().trim().max(240).optional().catch(undefined),
  orderBy: z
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
  filter: createFilterSchema({
    status_id: ids,
    assignee_id: ids,
    cycle_id: ids,
    project_id: ids,
    label_id: ids,
    label_group_id: ids,
    priority: createSelectFilterItemSearchSchema(z.enum(["0", "1", "2", "3"])),
  }),
});
export type IssueSearch = z.infer<typeof issueSearchSchema>;
