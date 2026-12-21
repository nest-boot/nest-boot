import { AuthModule } from "@nest-boot/auth";
import { Module } from "@nestjs/common";

import { FileCoreModule } from "./file-core.module.js";
import { UserFileResolver } from "./resolvers/user-file.resolver.js";
import { UserFilesResolver } from "./resolvers/user-files.resolver.js";
import { UserFileService } from "./services/user-file.service.js";

/** Provides the user file service and GraphQL resolvers. Register reference entities with FileModule.forFeature. */
@Module({
  imports: [FileCoreModule, AuthModule],
  providers: [UserFileService, UserFileResolver, UserFilesResolver],
  exports: [UserFileService],
})
export class UserFileModule {}
