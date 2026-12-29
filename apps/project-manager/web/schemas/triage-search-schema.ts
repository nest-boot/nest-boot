import { z } from "zod";
import { createSelectFilterItemSearchSchema } from "@/lib/graphql-connection.js";
import { columnSearchSchema } from "./list-columns.js";

export const triageSearchSchema = z
  .object({
    viewId: z
      .enum(["ready", "snoozed"])
      .or(z.uuid().toLowerCase())
      .default("ready")
      .catch("ready"),
    columns: columnSearchSchema("TRIAGE"),
    query: z.string().trim().max(240).optional().catch(undefined),
    filter: z
      .object({
        snoozed: z.literal(true).optional(),
        priority: createSelectFilterItemSearchSchema(
          z.enum(["0", "1", "2", "3"]),
        ),
      })
      .optional(),
    orderBy: z
      .object({
        field: z.enum(["NUMBER", "PRIORITY", "CREATED_AT"]),
        direction: z.enum(["ASC", "DESC"]),
      })
      .default({ field: "NUMBER", direction: "ASC" }),
  })
  .transform(({ viewId, filter, ...search }) => {
    const current =
      filter ?? (viewId === "snoozed" ? { snoozed: true as const } : undefined);
    return {
      ...search,
      filter: current,
      viewId:
        viewId === "ready" || viewId === "snoozed"
          ? current?.snoozed
            ? "snoozed"
            : "ready"
          : viewId,
    };
  });
