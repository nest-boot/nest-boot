import { LoggerModule } from "@nest-boot/logger";
import { Module } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "./graphql-logger.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql-logger.module-definition.js";
import { GraphQLLoggerPlugin } from "./graphql-logger.plugin.js";
import type { GraphQLLoggerModuleOptions } from "./interfaces/graphql-logger-module-options.interface.js";

/** Singleton core module hosting {@link GraphQLLoggerPlugin}. */
@Module({
  imports: [LoggerModule],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (
        options?: GraphQLLoggerModuleOptions,
      ): GraphQLLoggerModuleOptions => ({ ...options }),
    },
    GraphQLLoggerPlugin,
  ],
})
export class GraphQLLoggerCoreModule {}
