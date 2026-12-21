import { type DynamicModule, Module } from "@nestjs/common";

import { FILE_ATTACHMENT_ENTITIES } from "./file.constants.js";
import { ConfigurableModuleClass } from "./file.module-definition.js";
import { FileCoreModule } from "./file-core.module.js";
import { FileFeatureModule } from "./file-feature.module.js";
import type { FileAttachmentEntity } from "./types/file-attachment-entity.type.js";
import { UserFileModule } from "./user-file.module.js";
import { WorkspaceFileModule } from "./workspace-file.module.js";

/**
 * Configures core file storage, signed download redirects, and temporary uploads.
 * Call `FileModule.forRoot(...)` / `forRootAsync(...)` once at the application root
 * to mount `FileRedirectController` and `TemporaryFileUploadResolver`, and import
 * `FileModule` directly in feature modules that inject `FileService`.
 */
@Module({ imports: [FileCoreModule], exports: [FileCoreModule] })
export class FileModule extends ConfigurableModuleClass {
  /**
   * @param references - Concrete attachment tables in this domain.
   * @returns The scoped file modules and the registered attachment mappings.
   */
  static forFeature(
    references: readonly FileAttachmentEntity[],
  ): DynamicModule {
    const scopes = new Set<
      typeof WorkspaceFileModule | typeof UserFileModule
    >();
    for (const entity of references) {
      if (entity.fileScope !== "workspace" && entity.fileScope !== "user") {
        throw new TypeError(
          `Expected a file attachment entity, received ${entity.name}`,
        );
      }
      scopes.add(
        entity.fileScope === "workspace" ? WorkspaceFileModule : UserFileModule,
      );
    }
    return {
      module: FileFeatureModule,
      imports: [...scopes],
      providers: [{ provide: FILE_ATTACHMENT_ENTITIES, useValue: references }],
      exports: [...scopes],
    };
  }
}
