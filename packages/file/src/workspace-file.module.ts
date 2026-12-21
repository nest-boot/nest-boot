import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { FileUsage } from "./entities/file-usage.entity.js";
import { FileCoreModule } from "./file-core.module.js";
import { WorkspaceFileRepository } from "./repositories/workspace-file.repository.js";
import { WorkspaceFileResolver } from "./resolvers/workspace-file.resolver.js";
import { WorkspaceFilesResolver } from "./resolvers/workspace-files.resolver.js";
import { WorkspaceFileService } from "./services/workspace-file.service.js";

/** Provides the workspace file service and GraphQL resolvers. Register reference entities with FileModule.forFeature. */
@Module({
  imports: [
    DatabaseModule.forFeature({ entities: [FileUsage] }),
    FileCoreModule,
  ],
  providers: [
    WorkspaceFileRepository,
    WorkspaceFileService,
    WorkspaceFileResolver,
    WorkspaceFilesResolver,
  ],
  exports: [WorkspaceFileService],
})
export class WorkspaceFileModule {}
