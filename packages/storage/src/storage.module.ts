import { createDynamicController } from "@nest-boot/common";
import { type DynamicModule, Global, Module } from "@nestjs/common";

import { StorageDownloadController } from "./controllers/storage-download.controller.js";
import { StorageUploadController } from "./controllers/storage-upload.controller.js";
import { StorageService } from "./services/storage.service.js";
import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
} from "./storage.module-definition.js";
import { OPTIONAL_JWT_SERVICE_TOKEN } from "./utils/optional-jwt.util.js";
import { resolveDownloadControllerOptions } from "./utils/resolve-download-controller-options.util.js";
import { resolveUploadControllerOptions } from "./utils/resolve-upload-controller-options.util.js";

const downloadController = createDynamicController(StorageDownloadController, {
  inject: [
    { token: MODULE_OPTIONS_TOKEN, optional: true },
    { token: OPTIONAL_JWT_SERVICE_TOKEN, optional: true },
  ],
  useFactory: resolveDownloadControllerOptions,
});

const uploadController = createDynamicController(StorageUploadController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: resolveUploadControllerOptions,
});

/**
 * Global module that provides an S3-backed {@link StorageService}.
 *
 * Import the module directly to read the supported S3 environment variables,
 * or use {@link StorageModule.forRoot} and {@link StorageModule.forRootAsync}
 * for explicit configuration. Exports only {@link StorageService}; the AWS SDK
 * clients remain private implementation details owned by {@link StorageService}.
 */
@Global()
@Module({
  controllers: [downloadController.controller, uploadController.controller],
  providers: [
    StorageService,
    downloadController.provider,
    uploadController.provider,
  ],
  exports: [StorageService],
})
export class StorageModule extends ConfigurableModuleClass {
  /**
   * Registers the StorageModule with explicit storage options.
   * @param options - Storage configuration.
   * @returns Dynamic module configuration.
   */
  static override forRoot(options: typeof OPTIONS_TYPE = {}): DynamicModule {
    return super.forRoot(options);
  }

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
