import type { EntityCtor } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";
import { SetMetadata } from "@nestjs/common";

import { FILE_REFERENCE_GRAPHQL_SCOPE } from "../file.constants.js";
import { HasWorkspaceFileReferences } from "../interfaces/has-workspace-file-references.interface.js";
import type { WorkspaceFileReferenceOwner } from "../types/workspace-file-reference-owner.type.js";

/**
 * Adds the paginated workspace file reference field to GraphQL subclasses.
 * @template TBase - The workspace-scoped owner constructor.
 * @param base - The owner class to extend.
 * @returns An abstract GraphQL superclass.
 */
export function mixinWorkspaceFileReferences<
  TBase extends EntityCtor<WorkspaceFileReferenceOwner>,
>(base: TBase): TBase {
  const Base: EntityCtor<BaseEntity> = base;

  @ObjectType({
    isAbstract: true,
    implements: () => [HasWorkspaceFileReferences],
  })
  @SetMetadata(FILE_REFERENCE_GRAPHQL_SCOPE, "workspace")
  abstract class WorkspaceFileReferences extends Base {}

  return WorkspaceFileReferences as TBase;
}
