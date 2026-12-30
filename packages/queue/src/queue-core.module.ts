import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  HealthCheckModule,
  HealthCheckRegistry,
} from "@nest-boot/health-check";
import {
  RequestContextMiddlewareManager,
  RequestContextModule,
} from "@nest-boot/request-context";
import {
  Inject,
  Module,
  type OnApplicationShutdown,
  Scope,
} from "@nestjs/common";
import { DiscoveryModule, INQUIRER, ModulesContainer } from "@nestjs/core";

import { QueueStartCommand } from "./commands/queue-start.command.js";
import type { QueueOptions } from "./interfaces/queue-options.interface.js";
import {
  MODULE_OPTIONS_TOKEN,
  OWNED_MEMORY_REDIS_CLOSE,
  QUEUE_OPTIONS_BINDER,
  QUEUE_REF,
} from "./queue.constants.js";
import { QueueHealthIndicator } from "./queue.health-indicator.js";
import { QueueManager } from "./queue.manager.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./queue.module-definition.js";
import { BaseQueue } from "./queues/base.queue.js";
import type { QueueModuleOptions } from "./types/queue-module-options.type.js";
import { registerJobAuthorization } from "./utils/register-job-authorization.util.js";
import { resolveQueueOptions } from "./utils/resolve-queue-options.util.js";

interface OwnedQueueOptions extends QueueOptions {
  [OWNED_MEMORY_REDIS_CLOSE]?: () => Promise<void>;
}

/** Singleton core module hosting Redis queue configuration, discovery manager, and health indicator. */
@Module({
  imports: [
    ConfigModule,
    DiscoveryModule,
    RequestContextModule,
    HealthCheckModule,
  ],
  providers: [
    QueueManager,
    {
      provide: QueueHealthIndicator,
      inject: [
        QueueManager,
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        HealthCheckRegistry,
      ],
      useFactory: (
        queueManager: QueueManager,
        options: QueueModuleOptions | undefined,
        healthCheckRegistry: HealthCheckRegistry,
      ): QueueHealthIndicator | null =>
        options?.healthCheck === false
          ? null
          : new QueueHealthIndicator(queueManager, healthCheckRegistry),
    },
    QueueStartCommand,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
        ModulesContainer,
      ],
      useFactory: (
        options: QueueModuleOptions | undefined,
        configService: ConfigService,
        modulesContainer: ModulesContainer,
      ): Promise<QueueOptions> =>
        resolveQueueOptions(options, configService, modulesContainer),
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
  exports: [QUEUE_OPTIONS_BINDER, QueueManager],
})
export class QueueCoreModule implements OnApplicationShutdown {
  /**
   * Creates a new QueueCoreModule instance.
   * @param queueManager - Singleton queue manager tracking registered queues.
   * @param requestContextMiddlewareManager - Application request context middleware registry.
   * @param moduleOptions - Resolved root queue options.
   */
  constructor(
    private readonly queueManager: QueueManager,
    requestContextMiddlewareManager: RequestContextMiddlewareManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly moduleOptions: OwnedQueueOptions,
  ) {
    registerJobAuthorization(requestContextMiddlewareManager);
  }

  /** Closes registered queues before releasing any module-owned in-memory Redis handle. */
  async onApplicationShutdown(): Promise<void> {
    const closeMemory = this.moduleOptions[OWNED_MEMORY_REDIS_CLOSE];
    if (!closeMemory) {
      return;
    }
    try {
      await Promise.allSettled(
        this.queueManager.getQueues().map((queue) => queue[QUEUE_REF].close()),
      );
    } finally {
      await closeMemory();
    }
  }
}
