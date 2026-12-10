import { Module } from "@nestjs/common";

import { TemporaryDirectoryService } from "./services/temporary-directory.service.js";
import { TEMPORARY_DIRECTORY_SERVICE } from "./temporary-directory.constants.js";
import { ConfigurableModuleClass } from "./temporary-directory.module-definition.js";
import { TemporaryDirectoryCoreModule } from "./temporary-directory-core.module.js";

/** Provides request-context-scoped temporary directories. */
@Module({
  imports: [TemporaryDirectoryCoreModule],
  providers: [
    {
      provide: TemporaryDirectoryService,
      useExisting: TEMPORARY_DIRECTORY_SERVICE,
    },
  ],
  exports: [TemporaryDirectoryService],
})
export class TemporaryDirectoryModule extends ConfigurableModuleClass {}
