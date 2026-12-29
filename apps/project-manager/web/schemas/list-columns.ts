import { z } from "zod";

const columnIds = {
  AGENT_SKILL: ["name", "visibility", "description"],
  TRIAGE: ["status", "review"],
  WORKSPACE_FILE: ["mimeType", "size", "used"],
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
      (resource !== "ISSUE" && resource !== "PROJECT") ||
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
  const allowed = new Set(columnIds[resource]);
  if (resource === "ISSUE" || resource === "PROJECT")
    allowed.add("labelColumn");
  return z
    .array(z.string())
    .max(128)
    .transform((ids) => [...new Set(ids.filter((id) => allowed.has(id)))])
    .optional()
    .catch(undefined);
}
