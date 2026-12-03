import { createDynamicController } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";
import { ApplicationConfig, ModuleRef, ModulesContainer } from "@nestjs/core";
import { STATIC_CONTEXT } from "@nestjs/core/injector/constants.js";

import { StorageDownloadController } from "./controllers/storage-download.controller.js";
import { StorageUploadController } from "./controllers/storage-upload.controller.js";
import type { StorageJwtService } from "./interfaces/storage-jwt-service.interface.js";
import type { StorageModuleOptions } from "./interfaces/storage-module-options.interface.js";
import { StorageService } from "./services/storage.service.js";
import { MODULE_OPTIONS_TOKEN } from "./storage.module-definition.js";
import { resolveDownloadControllerOptions } from "./utils/resolve-download-controller-options.util.js";
import { OPTIONAL_JWT_SERVICE_TOKEN } from "./utils/resolve-optional-jwt-service-token.util.js";
import { resolveUploadControllerOptions } from "./utils/resolve-upload-controller-options.util.js";

const RESOLVED_JWT_SERVICE_TOKEN = Symbol("RESOLVED_JWT_SERVICE_TOKEN");

const downloadController = createDynamicController(StorageDownloadController, {
  inject: [
    { token: MODULE_OPTIONS_TOKEN, optional: true },
    { token: RESOLVED_JWT_SERVICE_TOKEN, optional: true },
  ],
  useFactory: resolveDownloadControllerOptions,
});

const uploadController = createDynamicController(StorageUploadController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: resolveUploadControllerOptions,
});

/** Singleton core module hosting StorageService and dynamic upload/download controllers. */
@Module({
  imports: [ConfigModule],
  controllers: [downloadController.controller, uploadController.controller],
  providers: [
    {
      provide: RESOLVED_JWT_SERVICE_TOKEN,
      inject: [
        ModulesContainer,
        { token: MODULE_OPTIONS_TOKEN, optional: true },
        { token: OPTIONAL_JWT_SERVICE_TOKEN, optional: true },
      ],
      useFactory: async (
        modulesContainer: ModulesContainer,
        options?: StorageModuleOptions,
        localJwt?: StorageJwtService,
      ): Promise<StorageJwtService | undefined> => {
        if (options?.download?.enabled === false) {
          return undefined;
        }
        if (localJwt) {
          return localJwt;
        }
        await Promise.resolve();
        for (const candidate of modulesContainer.values()) {
          if (!candidate.exports.has(OPTIONAL_JWT_SERVICE_TOKEN)) {
            continue;
          }
          const wrapper = candidate.providers.get(OPTIONAL_JWT_SERVICE_TOKEN);
          if (!wrapper) {
            continue;
          }
          const host = wrapper.getInstanceByContextId(STATIC_CONTEXT) as {
            donePromise?: Promise<unknown>;
            isPending?: boolean;
          };
          if (host.isPending && host.donePromise) {
            await host.donePromise;
          }
          const candidateModuleRef = candidate.providers.get(ModuleRef)
            ?.instance as ModuleRef | undefined;
          if (candidateModuleRef) {
            return candidateModuleRef.get<StorageJwtService>(
              OPTIONAL_JWT_SERVICE_TOKEN,
              {
                strict: true,
              },
            );
          }
        }
        return undefined;
      },
    },
    {
      provide: StorageService,
      inject: [
        { token: MODULE_OPTIONS_TOKEN, optional: true },
        { token: ApplicationConfig, optional: true },
        { token: RESOLVED_JWT_SERVICE_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: (
        options?: StorageModuleOptions,
        applicationConfig?: ApplicationConfig,
        jwt?: StorageJwtService,
      ) => new StorageService(options, applicationConfig, jwt),
    },
    downloadController.provider,
    uploadController.provider,
  ],
  exports: [StorageService],
})
export class StorageCoreModule {}
