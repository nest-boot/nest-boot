import { ConditionalModule } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { HealthCheckModule } from "@nest-boot/health-check";
import { RequestContextModule } from "@nest-boot/request-context";
import { Module, Scope } from "@nestjs/common";
import { DiscoveryModule, INQUIRER, ModuleRef } from "@nestjs/core";

import { QueueStartCommand } from "./commands/queue-start.command.js";
import {
  MODULE_OPTIONS_TOKEN,
  QUEUE_OPTIONS_BINDER,
} from "./queue.constants.js";
import { QueueHealthIndicator } from "./queue.health-indicator.js";
import { QueueManager } from "./queue.manager.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./queue.module-definition.js";
import { BaseQueue } from "./queues/base.queue.js";
import type { QueueModuleOptions } from "./types/queue-module-options.type.js";
import type { QueueOptions } from "./types/queue-options.type.js";
import { resolveQueueOptions } from "./utils/resolve-queue-options.util.js";

/** Singleton core module hosting Redis queue configuration, discovery manager, and health indicator. */
@Module({
  imports: [
    ConfigModule,
    DiscoveryModule,
    RequestContextModule,
    ConditionalModule.registerWhen(() => HealthCheckModule, {
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: QueueModuleOptions) =>
        options?.healthCheck !== false,
    }),
  ],
  providers: [
    QueueManager,
    {
      provide: QueueHealthIndicator,
      inject: [
        QueueManager,
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ModuleRef,
      ],
      useFactory: (
        queueManager: QueueManager,
        options: QueueModuleOptions | undefined,
        moduleRef: ModuleRef,
      ): QueueHealthIndicator | null =>
        options?.healthCheck === false
          ? null
          : new QueueHealthIndicator(queueManager, undefined, moduleRef),
    },
    QueueStartCommand,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: (
        options: QueueModuleOptions | undefined,
        configService: ConfigService,
      ): QueueOptions => resolveQueueOptions(options, configService),
    },
    {
      provide: QUEUE_OPTIONS_BINDER,
      scope: Scope.TRANSIENT,
      inject: [MODULE_OPTIONS_TOKEN, INQUIRER],
      useFactory: (moduleOptions: QueueOptions, inquirer?: object): true => {
        if (inquirer?.constructor) {
          BaseQueue[QUEUE_OPTIONS_BINDER](
            inquirer.constructor as abstract new (...args: never[]) => unknown,
            moduleOptions,
          );
        }
        return true;
      },
    },
  ],
  exports: [MODULE_OPTIONS_TOKEN, QUEUE_OPTIONS_BINDER, QueueManager],
})
export class QueueCoreModule {}
