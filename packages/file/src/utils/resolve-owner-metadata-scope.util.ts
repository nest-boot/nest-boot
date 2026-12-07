import type { EntityMetadata } from "@mikro-orm/core";
import { User, Workspace } from "@nest-boot/auth";

/**
 * Classifies discovered ORM metadata of a file reference owner into user or workspace scope.
 * @param owner - Discovered owner entity metadata.
 * @returns The tenancy scope shared by the owner and its referenced files.
 */
export function resolveOwnerMetadataScope(
  owner: EntityMetadata,
): "user" | "workspace" {
  if (owner.class === Workspace) {
    return "workspace";
  }
  if (owner.class === User) {
    return "user";
  }
  if (
    "workspace" in owner.properties &&
    owner.properties.workspace.targetMeta?.class === Workspace &&
    !owner.properties.workspace.nullable
  ) {
    return "workspace";
  }
  if (
    "user" in owner.properties &&
    owner.properties.user.targetMeta?.class === User &&
    !owner.properties.user.nullable
  ) {
    return "user";
  }
  throw new Error(
    `File reference owner ${owner.className} must belong to a User or Workspace`,
  );
}
