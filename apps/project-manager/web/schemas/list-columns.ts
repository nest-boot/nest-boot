import { z } from "zod";

const columnIds = {
  ISSUE: ["status", "assignee", "estimate", "cycle", "dueDate", "project"],
  PROJECT: ["status", "description"],
};

type Resource = keyof typeof columnIds;

// Keep only columns supported by the current list.
export function readViewColumns(resource: Resource, ids: Array<string>) {
  let hasLabel = false;
  return ids.filter((id) => {
    if (columnIds[resource].includes(id)) return true;
    if (
      hasLabel ||
      !id.startsWith("label:") ||
      !z.uuid().safeParse(id.slice(6)).success
    )
      return false;
    hasLabel = true;
    return true;
  });
}

export function columnSearchSchema(resource: Resource) {
  const allowed = new Set([...columnIds[resource], "labelColumn"]);
  return z
    .array(z.string())
    .max(128)
    .transform((ids) => [...new Set(ids.filter((id) => allowed.has(id)))])
    .optional()
    .catch(undefined);
}
