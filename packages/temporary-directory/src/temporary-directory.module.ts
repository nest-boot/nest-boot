import {
  type ConfigurableModuleAsyncOptions,
  type DynamicModule,
  Module,
} from "@nestjs/common";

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
  // Type-only declarations preserve the inherited registration implementations.
  declare static forRoot: <const Prefix extends string>(
    options?: TemporaryDirectoryModuleOptions<Prefix>,
  ) => DynamicModule;

  declare static forRootAsync: <const Prefix extends string>(
    options: ConfigurableModuleAsyncOptions<
      TemporaryDirectoryModuleOptions<Prefix>
    >,
  ) => DynamicModule;
}
