import type { Workspace } from "@nest-boot/auth";
import type { IdOrEntity } from "@nest-boot/database";

/**
 * Returns the workspace primary key without loading an entity.
 * @param workspace - Workspace ID or entity.
 * @returns The workspace ID.
 */
export function getWorkspaceId(workspace: IdOrEntity<Workspace>): string {
  return typeof workspace === "string" ? workspace : workspace.id;
}
