import { z } from "zod";
import { AgentSkillOrderField } from "@/gql/graphql.js";
import {
  OrderDirection,
  createConnectionSearchSchema,
  createFilterSchema,
  createInputFilterItemSearchSchema,
} from "@/lib/graphql-connection.js";
import { columnSearchSchema } from "./list-columns.js";

export const skillSearchSchema = createConnectionSearchSchema({
  pageSize: 20,
  orderField: AgentSkillOrderField,
  defaultOrderField: AgentSkillOrderField.NAME,
  defaultOrderDirection: OrderDirection.ASC,
  filterSchema: createFilterSchema({
    name: createInputFilterItemSearchSchema(),
    title: createInputFilterItemSearchSchema(),
  }),
}).and(
  z.object({
    viewId: z
      .literal("all")
      .or(z.uuid().toLowerCase())
      .default("all")
      .catch("all"),
    columns: columnSearchSchema("AGENT_SKILL"),
  }),
);

// Quote the whole prefix so spaces and colons stay part of the skill title.
export function skillQuery(query?: string) {
  const text = query?.trim();
  return text ? JSON.stringify(`${text}*`) : undefined;
}
