import type { EntityCtor } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";
import { SetMetadata } from "@nestjs/common";

import { FILE_REFERENCE_GRAPHQL_SCOPE } from "../file.constants.js";
import { HasUserFileReferences } from "../interfaces/has-user-file-references.interface.js";
import type { UserFileReferenceOwner } from "../types/user-file-reference-owner.type.js";

/**
 * Adds the paginated user file reference field to GraphQL subclasses.
 * @template TBase - The user-scoped owner constructor.
 * @param base - The owner class to extend.
 * @returns An abstract GraphQL superclass.
 */
export function mixinUserFileReferences<
  TBase extends EntityCtor<UserFileReferenceOwner>,
>(base: TBase): TBase {
  const Base: EntityCtor<BaseEntity> = base;

  @ObjectType({ isAbstract: true, implements: () => [HasUserFileReferences] })
  @SetMetadata(FILE_REFERENCE_GRAPHQL_SCOPE, "user")
  abstract class UserFileReferences extends Base {}

  return UserFileReferences as TBase;
}
