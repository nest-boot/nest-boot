import type { EntityCtor } from "@mikro-orm/core";
import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { type DynamicModule, Module } from "@nestjs/common";

import { FILE_REFERENCE_OWNERS } from "./file.constants.js";
import { FileCoreModule } from "./file-core.module.js";
import { FileFeatureModule } from "./file-feature.module.js";
import { UserFileResolver } from "./resolvers/user-file.resolver.js";
import { UserFilesResolver } from "./resolvers/user-files.resolver.js";
import { UserFileService } from "./services/user-file.service.js";
import type { UserFileReferenceOwner } from "./types/user-file-reference-owner.type.js";
import { UserFileReferencesModule } from "./user-file-references.module.js";
import { hasFileReferenceObjectType } from "./utils/has-file-reference-object-type.util.js";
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
  private static readonly referencesModule: DynamicModule = {
    module: UserFileReferencesModule,
    imports: [UserFileModule],
  };

  /**
   * Registers user-scoped file reference owners and re-exports `UserFileModule`.
   * @param owners - `User` or `BaseEntity` subclasses belonging to a user.
   * @returns Feature module registering user-scoped reference owners.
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

    return {
      module: FileFeatureModule,
      imports: [
        DatabaseModule.forFeature({ entities }),
        ...(entities.some((owner) => hasFileReferenceObjectType(owner, "user"))
          ? [UserFileModule, UserFileModule.referencesModule]
          : [UserFileModule]),
      ],
      providers: [{ provide: FILE_REFERENCE_OWNERS, useValue: entities }],
      exports: [UserFileModule],
    };
  }
}
