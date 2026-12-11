import { ConfigModule, ConfigService } from "@nest-boot/config";
import { ApolloDriver } from "@nestjs/apollo";
import { Logger, Module } from "@nestjs/common";
import { APP_FILTER, DiscoveryModule, DiscoveryService } from "@nestjs/core";
import { GraphQLModule as BaseGraphQLModule } from "@nestjs/graphql";
import type { GraphQLSchema } from "graphql";

import { MODULE_OPTIONS_TOKEN } from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql.module-definition.js";
import { GraphQLQueryFieldFeature } from "./graphql-query-field-feature.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";
import { transformQuerySchema } from "./utils/transform-query-schema.util.js";

const GRAPHQL_RUNTIME_MODE = Symbol("GraphQLRuntimeMode");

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
        sortSchema: true,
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
      driver: ApolloDriver,
      imports: [graphqlOptionsModule, DiscoveryModule],
      inject: [
        MODULE_OPTIONS_TOKEN,
        GRAPHQL_RUNTIME_MODE,
        DiscoveryService,
        GraphQLExceptionFilter,
      ],
      useFactory: (
        options: GraphQLModuleOptions | null,
        isRuntimeMode: boolean | null,
        discovery: DiscoveryService,
        exceptionFilter: GraphQLExceptionFilter,
      ) => {
        const resolvedOptions = { ...options };
        delete resolvedOptions.debug;
        const providers = isRuntimeMode
          ? discovery
              .getProviders()
              .filter((provider) => provider.token === GraphQLQueryFieldFeature)
          : [];
        const { autoSchemaFile } = {
          autoSchemaFile: isRuntimeMode ? "schema.gql" : true,
          ...resolvedOptions,
        };
        const transformAutoSchemaFile =
          providers.length > 0 || resolvedOptions.transformAutoSchemaFile;
        const schemaPath =
          typeof autoSchemaFile === "object"
            ? autoSchemaFile?.path
            : autoSchemaFile;
        // Nest invokes transformSchema for the SDL file before the executable schema.
        // Enabling that pass for a feature must not opt the application's transform into it.
        let skipApplicationTransform =
          !!schemaPath &&
          typeof schemaPath === "string" &&
          providers.length > 0 &&
          !resolvedOptions.transformAutoSchemaFile;
        return {
          path: "/graphql",
          useGlobalPrefix: true,
          sortSchema: true,
          graphiql: true,
          ...resolvedOptions,
          autoSchemaFile,
          transformAutoSchemaFile,
          async transformSchema(schema: GraphQLSchema) {
            const transform = skipApplicationTransform
              ? undefined
              : resolvedOptions.transformSchema;
            skipApplicationTransform = false;
            return await transformQuerySchema(
              schema,
              providers.map(
                (provider) => provider.instance as GraphQLQueryFieldFeature,
              ),
              exceptionFilter,
              transform,
            );
          },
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
