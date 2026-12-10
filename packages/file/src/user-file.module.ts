import type { EntityCtor } from "@mikro-orm/core";
import { AuthModule, User } from "@nest-boot/auth";
import { TypeMetadataStorage } from "@nest-boot/graphql";
import { type DynamicModule, Module } from "@nestjs/common";

import { FILE_REFERENCE_OWNERS } from "./file.constants.js";
import { FileCoreModule } from "./file-core.module.js";
import { UserFileResolver } from "./resolvers/user-file.resolver.js";
import { UserFilesResolver } from "./resolvers/user-files.resolver.js";
import { UserFileService } from "./services/user-file.service.js";
import type { UserFileReferenceOwner } from "./types/user-file-reference-owner.type.js";
import { UserFileFeatureModule } from "./user-file-feature.module.js";
import { createFileOwnerResolver } from "./utils/create-file-owner-resolver.util.js";
import { resolveFileOwnerScope } from "./utils/resolve-file-owner-scope.util.js";

/**
 * Enables user-owned managed files (`UserFileService`, `UserFileResolver`, `UserFilesResolver`)
 * and user-scoped database mappings. Import directly in modules injecting `UserFileService`,
 * or call `UserFileModule.forFeature([Owner])` in domain modules that own user-scoped file references.
 */
@Module({
  imports: [FileCoreModule, AuthModule],
  providers: [UserFileService, UserFileResolver, UserFilesResolver],
  exports: [UserFileService],
})
export class UserFileModule {
  /**
   * Registers user-scoped file reference owners, attaches paginated `files` fields to
   * GraphQL object owners, and re-exports `UserFileModule` for `UserFileService` injection.
   * @param owners - `User` or `BaseEntity` subclasses belonging to a user.
   * @returns Feature module registering user-scoped reference owners and field resolvers.
   * @throws {Error} When any supplied owner does not belong to the user scope.
   */
  static forFeature(
    owners: readonly EntityCtor<UserFileReferenceOwner>[],
  ): DynamicModule {
    const entities = [...new Set(owners)];
    for (const owner of entities) {
      const scope = resolveFileOwnerScope(owner);
      if (scope !== "user") {
        throw new Error(
          `File reference owner "${owner.name}" belongs to the "${scope}" scope; register it via WorkspaceFileModule.forFeature([${owner.name}])`,
        );
      }
    }
    const objectTypes = new Set(
      TypeMetadataStorage.getObjectTypesMetadata().map(({ target }) => target),
    );
    return {
      module: UserFileFeatureModule,
      imports: [UserFileModule],
      providers: [
        { provide: FILE_REFERENCE_OWNERS, useValue: entities },
        ...entities
          .filter((owner) => owner !== User && objectTypes.has(owner))
          .map((owner) => createFileOwnerResolver(owner, "user")),
      ],
      exports: [UserFileModule],
    };
  }
}
