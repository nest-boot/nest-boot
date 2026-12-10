import { type DynamicModule, Module } from "@nestjs/common";

import type { TemporaryDirectoryModuleOptions } from "./interfaces/temporary-directory-module-options.interface.js";
import { TemporaryDirectoryService } from "./services/temporary-directory.service.js";
import { ConfigurableModuleClass } from "./temporary-directory.module-definition.js";
import { TemporaryDirectoryCoreModule } from "./temporary-directory-core.module.js";

/** Provides request-context-scoped temporary directories. */
@Module({
  imports: [TemporaryDirectoryCoreModule],
  providers: [TemporaryDirectoryService],
  exports: [TemporaryDirectoryService],
})
export class TemporaryDirectoryModule extends ConfigurableModuleClass {
  /**
   * Configures the base directory for the application.
   * @param options - Directory settings. Omit to use the default base directory.
   * @returns The configured temporary directory module.
   */
  static override forRoot(
    options: TemporaryDirectoryModuleOptions = {},
  ): DynamicModule {
    return super.forRoot(options);
  }
}
