import { ConfigModule, ConfigService } from "@nest-boot/config";
import { ApolloDriver } from "@nestjs/apollo";
import { Logger, Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { GraphQLModule as BaseGraphQLModule } from "@nestjs/graphql";
import type { GraphQLSchema } from "graphql";

import { MODULE_OPTIONS_TOKEN } from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql.module-definition.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";
import { applyDefaultFieldComplexity } from "./utils/apply-default-field-complexity.util.js";

const GRAPHQL_RUNTIME_MODE = Symbol("GraphQLRuntimeMode");

const graphqlOptionsModule = {
  module: class GraphQLRuntimeProbeModule {},
  imports: [ConfigModule],
  providers: [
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
        sortSchema: true,
        graphiql: true,
        ...options,
        debug:
          options?.debug ??
          configService.get<string>("NODE_ENV") !== "production",
      }),
    },
  ],
  exports: [GRAPHQL_RUNTIME_MODE, MODULE_OPTIONS_TOKEN],
};

/** Singleton core module hosting Apollo Server configuration and exception filter. */
@Module({
  imports: [
    graphqlOptionsModule,
    BaseGraphQLModule.forRootAsync({
      driver: ApolloDriver,
      imports: [graphqlOptionsModule],
      inject: [MODULE_OPTIONS_TOKEN, GRAPHQL_RUNTIME_MODE],
      useFactory: (
        options?: GraphQLModuleOptions | null,
        isRuntimeMode?: boolean | null,
      ) => {
        const resolvedOptions = { ...options };
        delete resolvedOptions.debug;
        return {
          path: "/graphql",
          useGlobalPrefix: true,
          autoSchemaFile: isRuntimeMode ? "schema.gql" : true,
          sortSchema: true,
          graphiql: true,
          ...resolvedOptions,
          transformSchema(schema: GraphQLSchema) {
            applyDefaultFieldComplexity(schema);
            return resolvedOptions.transformSchema?.(schema) ?? schema;
          },
        };
      },
    }),
  ],
  providers: [
    Logger,
    {
      provide: APP_FILTER,
      useClass: GraphQLExceptionFilter,
    },
  ],
  exports: [graphqlOptionsModule],
})
export class GraphQLCoreModule {}
