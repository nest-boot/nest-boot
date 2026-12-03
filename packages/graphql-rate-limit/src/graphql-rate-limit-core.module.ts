import { BaseContext, GraphQLRequestContext } from "@apollo/server";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module, type OnApplicationShutdown } from "@nestjs/common";
import { ModuleRef, ModulesContainer } from "@nestjs/core";
import { STATIC_CONTEXT } from "@nestjs/core/injector/constants.js";
import { Request } from "express";
import { Redis } from "ioredis";

import { GraphQLRateLimitDriver } from "./drivers/index.js";
import { OPTIONS_TOKEN } from "./graphql-rate-limit.constants.js";
import { MODULE_OPTIONS_TOKEN } from "./graphql-rate-limit.module-definition.js";
import { GraphQLRateLimitPlugin } from "./graphql-rate-limit.plugin.js";
import { GraphQLRateLimitStorage } from "./graphql-rate-limit.storage.js";
import {
  GraphQLRateLimitModuleOptions,
  GraphQLRateLimitOptions,
} from "./interfaces/index.js";
import { createGraphQLRateLimitDriver } from "./utils/create-graphql-rate-limit-driver.util.js";

/** Singleton core module hosting GraphQL rate limit plugin, storage, and driver. */
@Module({
  imports: [ConfigModule],
  providers: [
    GraphQLRateLimitPlugin,
    GraphQLRateLimitStorage,
    {
      provide: GraphQLRateLimitDriver,
      inject: [
        OPTIONS_TOKEN,
        ModulesContainer,
        { token: Redis, optional: true },
        ConfigService,
      ],
      useFactory: async (
        options: GraphQLRateLimitOptions,
        modulesContainer: ModulesContainer,
        localRedis?: Redis,
      ) => {
        let redis = localRedis;
        if (!redis) {
          await Promise.resolve();
          for (const candidate of modulesContainer.values()) {
            if (
              candidate.metatype.name !== "RedisCoreModule" ||
              !candidate.exports.has(Redis)
            ) {
              continue;
            }
            const wrapper = candidate.providers.get(Redis);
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
              redis = candidateModuleRef.get(Redis, { strict: true });
              break;
            }
          }
        }
        return createGraphQLRateLimitDriver(options, redis);
      },
    },
    {
      provide: OPTIONS_TOKEN,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (
        options?: GraphQLRateLimitModuleOptions,
      ): GraphQLRateLimitOptions => {
        return {
          driver: options?.driver,
          connection: options?.connection,
          maxComplexity: options?.maxComplexity ?? 1000,
          defaultComplexity: options?.defaultComplexity ?? 0,
          keyPrefix: options?.keyPrefix ?? "graphql-rate-limit",
          restoreRate: options?.restoreRate ?? 100,
          maximumAvailable: options?.maximumAvailable ?? 2000,
          getId:
            options?.getId ??
            ((args: GraphQLRequestContext<BaseContext>) => {
              const req = (args.contextValue as { req: Request }).req;
              const ip = req.ips.length ? req.ips[0] : req.ip;

              if (typeof ip === "undefined") {
                throw new Error(
                  "Unable to determine client IP address for rate limiting. Please ensure the Express 'trust proxy' setting is configured correctly or provide a custom 'getId' function in the module options.",
                );
              }

              return ip;
            }),
        };
      },
    },
  ],
  exports: [GraphQLRateLimitDriver, OPTIONS_TOKEN],
})
export class GraphQLRateLimitCoreModule implements OnApplicationShutdown {
  /**
   * Creates a new GraphQLRateLimitCoreModule instance.
   * @param graphQLRateLimitDriver - Selected rate limit storage driver
   */
  constructor(
    private readonly graphQLRateLimitDriver: GraphQLRateLimitDriver,
  ) {}

  /** Gracefully closes the selected driver when the application shuts down. */
  async onApplicationShutdown(): Promise<void> {
    await this.graphQLRateLimitDriver.close();
  }
}
