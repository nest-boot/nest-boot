import type { EntityCtor } from "@mikro-orm/core";
import { AuthModule, User, Workspace } from "@nest-boot/auth";
import { TypeMetadataStorage } from "@nest-boot/graphql";
import { type DynamicModule, Module } from "@nestjs/common";

import { FILE_REFERENCE_OWNERS } from "./file.constants.js";
import { ConfigurableModuleClass } from "./file.module-definition.js";
import { FileCoreModule } from "./file-core.module.js";
import { FileFeatureModule } from "./file-feature.module.js";
import type { FileReferenceOwner } from "./types/file-reference-owner.type.js";
import { createFileOwnerResolver } from "./utils/create-file-owner-resolver.util.js";

/** Configure once at the root and import in each module that injects file services. */
@Module({ imports: [FileCoreModule], exports: [FileCoreModule] })
export class FileModule extends ConfigurableModuleClass {
  /**
   * Registers all file reference owners and adds a files field to GraphQL object types.
   * @param owners - User, Workspace or BaseEntity subclasses belonging to a user or workspace.
   * @returns A local registration collected before database discovery.
   */
  static forFeature(
    owners: readonly EntityCtor<FileReferenceOwner>[],
  ): DynamicModule {
    const entities = [...new Set(owners)];
    const objectTypes = new Set(
      TypeMetadataStorage.getObjectTypesMetadata().map(({ target }) => target),
    );
    return {
      module: FileFeatureModule,
      imports: [FileModule, AuthModule],
      providers: [
        { provide: FILE_REFERENCE_OWNERS, useValue: entities },
        ...entities
          .filter(
            (owner) =>
              owner !== User && owner !== Workspace && objectTypes.has(owner),
          )
          .flatMap(createFileOwnerResolver),
      ],
    };
  }
}
