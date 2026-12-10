import { Module } from "@nestjs/common";

import { TemporaryDirectoryService } from "./services/temporary-directory.service.js";
import { ConfigurableModuleClass } from "./temporary-directory.module-definition.js";
import { TemporaryDirectoryCoreModule } from "./temporary-directory-core.module.js";

/** Provides request-context-scoped temporary directories. */
@Module({
  imports: [TemporaryDirectoryCoreModule],
  providers: [TemporaryDirectoryService],
  exports: [TemporaryDirectoryService],
})
export class TemporaryDirectoryModule extends ConfigurableModuleClass {}
