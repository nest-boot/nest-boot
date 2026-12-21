import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { FileUsage } from "./entities/file-usage.entity.js";
import { FileCoreModule } from "./file-core.module.js";
import { UserFileRepository } from "./repositories/user-file.repository.js";
import { UserFileResolver } from "./resolvers/user-file.resolver.js";
import { UserFilesResolver } from "./resolvers/user-files.resolver.js";
import { UserFileService } from "./services/user-file.service.js";

/** Provides the user file service and GraphQL resolvers. Register reference entities with FileModule.forFeature. */
@Module({
  imports: [
    DatabaseModule.forFeature({ entities: [FileUsage] }),
    FileCoreModule,
    AuthModule,
  ],
  providers: [
    UserFileRepository,
    UserFileService,
    UserFileResolver,
    UserFilesResolver,
  ],
  exports: [UserFileService],
})
export class UserFileModule {}
