import { type DynamicModule, Module } from "@nestjs/common";

import {
  ConfigurableModuleClass,
  type OPTIONS_TYPE,
} from "./file.module-definition.js";
import { FileCoreModule } from "./file-core.module.js";

/**
 * Configures core file storage, signed download redirects, and temporary uploads.
 * Call `FileModule.forRoot(...)` / `forRootAsync(...)` once at the application root
 * to mount `FileRedirectController` and `TemporaryFileUploadResolver`, and import
 * `FileModule` directly in feature modules that inject `FileService`.
 */
@Module({ imports: [FileCoreModule], exports: [FileCoreModule] })
export class FileModule extends ConfigurableModuleClass {
  /**
   * Registers the root file module with synchronous runtime options and optional
   * `fileRedirectController` / `temporaryFileUploadResolver` configuration.
   * @param options - File module runtime and structural options.
   * @returns Configured dynamic module.
   */
  static override forRoot(options: typeof OPTIONS_TYPE = {}): DynamicModule {
    return super.forRoot(options);
  }
}
