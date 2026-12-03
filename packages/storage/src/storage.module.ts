import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
} from "./storage.module-definition.js";
import { StorageCoreModule } from "./storage-core.module.js";

/**
 * Module that provides an S3-backed {@link StorageService}.
 *
 * Import the module directly to read the supported S3 environment variables,
 * or use {@link StorageModule.forRoot} and {@link StorageModule.forRootAsync}
 * for explicit configuration. Exports only {@link StorageService}; the AWS SDK
 * clients remain private implementation details owned by {@link StorageService}.
 */
@Module({
  imports: [StorageCoreModule],
  exports: [StorageCoreModule],
})
export class StorageModule extends ConfigurableModuleClass {
  /**
   * Registers the StorageModule asynchronously.
   * @param options - Async configuration options.
   * @returns Dynamic module configuration.
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
