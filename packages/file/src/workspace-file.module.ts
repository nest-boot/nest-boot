import type { EntityCtor } from "@mikro-orm/core";
import { DatabaseModule } from "@nest-boot/database";
import { type DynamicModule, Module } from "@nestjs/common";

import { FILE_REFERENCE_OWNERS } from "./file.constants.js";
import { FileCoreModule } from "./file-core.module.js";
import { FileFeatureModule } from "./file-feature.module.js";
import { WorkspaceFileResolver } from "./resolvers/workspace-file.resolver.js";
import { WorkspaceFilesResolver } from "./resolvers/workspace-files.resolver.js";
import { WorkspaceFileService } from "./services/workspace-file.service.js";
import type { WorkspaceFileReferenceOwner } from "./types/workspace-file-reference-owner.type.js";
import { hasFileReferenceObjectType } from "./utils/has-file-reference-object-type.util.js";
import { resolveFileOwnerScope } from "./utils/resolve-file-owner-scope.util.js";
import { WorkspaceFileReferencesModule } from "./workspace-file-references.module.js";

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
  private static readonly referencesModule: DynamicModule = {
    module: WorkspaceFileReferencesModule,
    imports: [WorkspaceFileModule],
  };

  /**
   * Registers workspace-scoped file reference owners and re-exports `WorkspaceFileModule`.
   * @param owners - `Workspace` or `BaseEntity` subclasses belonging to a workspace.
   * @returns Feature module registering workspace-scoped reference owners.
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

    return {
      module: FileFeatureModule,
      imports: [
        DatabaseModule.forFeature({ entities }),
        ...(entities.some((owner) =>
          hasFileReferenceObjectType(owner, "workspace"),
        )
          ? [WorkspaceFileModule, WorkspaceFileModule.referencesModule]
          : [WorkspaceFileModule]),
      ],
      providers: [{ provide: FILE_REFERENCE_OWNERS, useValue: entities }],
      exports: [WorkspaceFileModule],
    };
  }
}
