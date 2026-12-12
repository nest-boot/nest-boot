import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Logger, Module } from "@nestjs/common";
import { APP_FILTER, DiscoveryModule } from "@nestjs/core";
import { GraphQLModule as BaseGraphQLModule } from "@nestjs/graphql";

import {
  GRAPHQL_RUNTIME_MODE,
  MODULE_OPTIONS_TOKEN,
} from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql.module-definition.js";
import { SchemaTransformApolloDriver } from "./schema-transform-apollo.driver.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";

const graphqlOptionsModule = {
  module: class GraphQLRuntimeProbeModule {},
  imports: [ConfigModule],
  providers: [
    Logger,
    GraphQLExceptionFilter,
    {
      provide: GRAPHQL_RUNTIME_MODE,
      useFactory: () => true,
    },
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: (
        options: GraphQLModuleOptions | undefined,
        configService: ConfigService,
      ): GraphQLModuleOptions => ({
        path: "/graphql",
        useGlobalPrefix: true,
        graphiql: true,
        ...options,
        debug:
          options?.debug ??
          configService.get<string>("NODE_ENV") !== "production",
      }),
    },
  ],
  exports: [GRAPHQL_RUNTIME_MODE, MODULE_OPTIONS_TOKEN, GraphQLExceptionFilter],
};

/** Singleton core module hosting Apollo Server configuration and exception filter. */
@Module({
  imports: [
    graphqlOptionsModule,
    BaseGraphQLModule.forRootAsync({
      driver: SchemaTransformApolloDriver,
      imports: [graphqlOptionsModule, DiscoveryModule],
      inject: [MODULE_OPTIONS_TOKEN, GRAPHQL_RUNTIME_MODE],
      useFactory: (
        options: GraphQLModuleOptions | null,
        isRuntimeMode: boolean | null,
      ) => {
        const resolvedOptions = { ...options };
        delete resolvedOptions.debug;
        return {
          path: "/graphql",
          useGlobalPrefix: true,
          autoSchemaFile: isRuntimeMode ? "schema.gql" : true,
          graphiql: true,
          ...resolvedOptions,
          sortSchema: true,
          transformAutoSchemaFile: true,
        };
      },
    }),
  ],
  providers: [
    {
      provide: APP_FILTER,
      useExisting: GraphQLExceptionFilter,
    },
  ],
  exports: [graphqlOptionsModule],
})
export class GraphQLCoreModule {}
