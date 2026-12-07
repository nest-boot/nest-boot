import {
  type EntityClass,
  type EntityProperty,
  EntitySchema,
  MetadataStorage,
} from "@mikro-orm/core";
import { User, Workspace } from "@nest-boot/auth";

import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";

/**
 * Classifies a file reference owner entity into its user or workspace scope.
 * @param entity - Registered owner entity constructor.
 * @returns The tenancy scope shared by the owner and its referenced files.
 */
export function resolveFileOwnerScope(
  entity: EntityClass<FileReferenceOwner>,
): "user" | "workspace" {
  if (entity === Workspace) {
    return "workspace";
  }
  if (entity === User) {
    return "user";
  }

  let userProperty: EntityProperty | undefined;
  let workspaceProperty: EntityProperty | undefined;
  const decorated = Object.values(MetadataStorage.getMetadata());

  for (
    let current: unknown = entity;
    typeof current === "function" && current !== Function.prototype;
    current = Object.getPrototypeOf(current)
  ) {
    const schema = EntitySchema.REGISTRY.get(current);
    schema?.init();
    const meta = decorated.find((entry) => entry.class === current);
    const properties: Record<string, EntityProperty> = {
      ...(meta?.properties as Record<string, EntityProperty> | undefined),
      ...(schema?.meta.properties as
        | Record<string, EntityProperty>
        | undefined),
    };
    workspaceProperty ??= properties.workspace;
    userProperty ??= properties.user;
  }

  if (
    workspaceProperty?.entity?.() === Workspace &&
    !workspaceProperty.nullable
  ) {
    return "workspace";
  }
  if (userProperty?.entity?.() === User && !userProperty.nullable) {
    return "user";
  }
  throw new Error(
    `File reference owner ${entity.name} must belong to a User or Workspace via mixinUser, mixinWorkspace or an explicit @ManyToOne(() => User | Workspace) relation`,
  );
}
