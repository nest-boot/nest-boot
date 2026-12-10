import type { EntityCtor } from "@mikro-orm/core";
import { Workspace } from "@nest-boot/auth";
import { TypeMetadataStorage } from "@nest-boot/graphql";
import { type DynamicModule, Module } from "@nestjs/common";

import { FILE_REFERENCE_OWNERS } from "./file.constants.js";
import { FileCoreModule } from "./file-core.module.js";
import { WorkspaceFileResolver } from "./resolvers/workspace-file.resolver.js";
import { WorkspaceFilesResolver } from "./resolvers/workspace-files.resolver.js";
import { WorkspaceFileService } from "./services/workspace-file.service.js";
import type { WorkspaceFileReferenceOwner } from "./types/workspace-file-reference-owner.type.js";
import { createFileOwnerResolver } from "./utils/create-file-owner-resolver.util.js";
import { resolveFileOwnerScope } from "./utils/resolve-file-owner-scope.util.js";
import { WorkspaceFileFeatureModule } from "./workspace-file-feature.module.js";

/**
 * Enables workspace-owned managed files (`WorkspaceFileService`, `WorkspaceFileResolver`,
 * `WorkspaceFilesResolver`) and workspace-scoped database mappings. Import directly in
 * modules injecting `WorkspaceFileService`, or call `WorkspaceFileModule.forFeature([Owner])`
 * in domain modules that own workspace-scoped file references.
 */
@Module({
  imports: [FileCoreModule],
  providers: [
    WorkspaceFileService,
    WorkspaceFileResolver,
    WorkspaceFilesResolver,
  ],
  exports: [WorkspaceFileService],
})
export class WorkspaceFileModule {
  /**
   * Registers workspace-scoped file reference owners, attaches paginated `files` fields to
   * GraphQL object owners, and re-exports `WorkspaceFileModule` for `WorkspaceFileService` injection.
   * @param owners - `Workspace` or `BaseEntity` subclasses belonging to a workspace.
   * @returns Feature module registering workspace-scoped reference owners and field resolvers.
   * @throws {Error} When any supplied owner does not belong to the workspace scope.
   */
  static forFeature(
    owners: readonly EntityCtor<WorkspaceFileReferenceOwner>[],
  ): DynamicModule {
    const entities = [...new Set(owners)];
    for (const owner of entities) {
      const scope = resolveFileOwnerScope(owner);
      if (scope !== "workspace") {
        throw new Error(
          `File reference owner "${owner.name}" belongs to the "${scope}" scope; register it via UserFileModule.forFeature([${owner.name}])`,
        );
      }
    }
    const objectTypes = new Set(
      TypeMetadataStorage.getObjectTypesMetadata().map(({ target }) => target),
    );
    return {
      module: WorkspaceFileFeatureModule,
      imports: [WorkspaceFileModule],
      providers: [
        { provide: FILE_REFERENCE_OWNERS, useValue: entities },
        ...entities
          .filter((owner) => owner !== Workspace && objectTypes.has(owner))
          .map((owner) => createFileOwnerResolver(owner, "workspace")),
      ],
      exports: [WorkspaceFileModule],
    };
  }
}
