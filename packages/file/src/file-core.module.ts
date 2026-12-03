import type { EntityCtor } from "@mikro-orm/core";
import { AuthModule, WorkspaceService } from "@nest-boot/auth";
import { createDynamicController } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { DatabaseModule } from "@nest-boot/database";
import { createDynamicResolver } from "@nest-boot/graphql";
import { QueueModule } from "@nest-boot/queue";
import { ScheduleModule } from "@nest-boot/schedule";
import { Module } from "@nestjs/common";
import {
  DiscoveryModule,
  DiscoveryService,
  ModuleRef,
  ModulesContainer,
} from "@nestjs/core";
import { STATIC_CONTEXT } from "@nestjs/core/injector/constants.js";

import { FileRedirectController } from "./controllers/file-redirect.controller.js";
import { MODULE_OPTIONS_TOKEN } from "./file.module-definition.js";
import type { FileJwtService } from "./interfaces/file-jwt-service.interface.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import type { FileReferenceOwner } from "./interfaces/file-reference-owner.interface.js";
import { FileProcessor } from "./processors/file.processor.js";
import { FileQueue } from "./queues/file.queue.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import { FileRetentionScheduler } from "./schedulers/file-retention.scheduler.js";
import { FileService } from "./services/file.service.js";
import { FileLifecycleService } from "./services/file-lifecycle.service.js";
import { FileLinkService } from "./services/file-link.service.js";
import { FileStorageService } from "./services/file-storage.service.js";
import {
  FILE_JWT_SERVICE,
  FILE_REFERENCE_OWNERS,
} from "./storage.constants.js";
import { createFileMapping } from "./utils/create-file-mapping.util.js";
import { OPTIONAL_JWT_SERVICE_TOKEN } from "./utils/resolve-optional-jwt-service-token.util.js";
import { resolveRedirectControllerOptions } from "./utils/resolve-redirect-controller-options.util.js";
import { resolveUploadResolverOptions } from "./utils/resolve-upload-resolver-options.util.js";
import { FileResolver } from "./workspace/resolvers/file.resolver.js";

const temporaryUploadResolver = createDynamicResolver(
  TemporaryFileUploadResolver,
  {
    inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
    useFactory: (options?: FileModuleOptions) =>
      resolveUploadResolverOptions(options?.upload),
  },
);

const redirectController = createDynamicController(FileRedirectController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }, FILE_JWT_SERVICE],
  useFactory: resolveRedirectControllerOptions,
});

/** Shared file storage, resolvers, redirect controller and background workers. */
@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AuthModule,
    QueueModule,
    ScheduleModule,
    DatabaseModule.forFeatureAsync({
      imports: [DiscoveryModule],
      inject: [DiscoveryService],
      useFactory: (discovery: DiscoveryService) => {
        const owners = discovery
          .getProviders()
          .filter((provider) => provider.token === FILE_REFERENCE_OWNERS)
          .flatMap(
            (provider) =>
              provider.instance as readonly EntityCtor<FileReferenceOwner>[],
          );
        return createFileMapping(owners);
      },
    }),
  ],
  controllers: [redirectController.controller],
  providers: [
    {
      provide: FILE_JWT_SERVICE,
      inject: [
        ModulesContainer,
        { token: MODULE_OPTIONS_TOKEN, optional: true },
        { token: OPTIONAL_JWT_SERVICE_TOKEN, optional: true },
      ],
      useFactory: async (
        modulesContainer: ModulesContainer,
        options?: FileModuleOptions,
        localJwt?: FileJwtService,
      ): Promise<FileJwtService | undefined> => {
        if (options?.redirect?.enabled === false) {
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
            return candidateModuleRef.get<FileJwtService>(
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
      provide: FileStorageService,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
      useFactory: (options?: FileModuleOptions) =>
        new FileStorageService(options),
    },
    FileLinkService,
    FileRetentionScheduler,
    FileQueue,
    FileProcessor,
    FileLifecycleService,
    FileService,
    {
      provide: FileResolver,
      inject: [FileService, WorkspaceService],
      useFactory: (files: FileService, workspaces: WorkspaceService | null) =>
        workspaces ? new FileResolver(files) : null,
    },
    {
      provide: TemporaryFileUploadResolver,
      useClass: temporaryUploadResolver.resolver,
    },
    temporaryUploadResolver.provider,
    redirectController.provider,
  ],
  exports: [FileService],
})
export class FileCoreModule {}
