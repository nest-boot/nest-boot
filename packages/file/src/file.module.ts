import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./file.module-definition.js";
import { FileCoreModule } from "./file-core.module.js";

/**
 * Configures core file storage, signed download redirects, and temporary uploads.
 * Call `FileModule.forRoot(...)` / `forRootAsync(...)` once at the application root
 * to mount `FileRedirectController` and `TemporaryFileUploadResolver`, and import
 * `FileModule` directly in feature modules that inject `FileService`.
 */
@Module({ imports: [FileCoreModule], exports: [FileCoreModule] })
export class FileModule extends ConfigurableModuleClass {}
