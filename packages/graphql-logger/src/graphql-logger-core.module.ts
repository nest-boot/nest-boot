import { LoggerModule } from "@nest-boot/logger";
import { Module } from "@nestjs/common";

import { GraphQLLoggerPlugin } from "./graphql-logger.plugin.js";

/** Singleton core module hosting {@link GraphQLLoggerPlugin}. */
@Module({
  imports: [LoggerModule],
  providers: [GraphQLLoggerPlugin],
})
export class GraphQLLoggerCoreModule {}
