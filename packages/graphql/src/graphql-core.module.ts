import { ConfigModule, ConfigService } from "@nest-boot/config";
import { ApolloDriver } from "@nestjs/apollo";
import { Logger, Module } from "@nestjs/common";
import { APP_FILTER, DiscoveryModule, DiscoveryService } from "@nestjs/core";
import { GraphQLModule as BaseGraphQLModule } from "@nestjs/graphql";
import type { GraphQLSchema } from "graphql";

import {
  GRAPHQL_SCHEMA_TRANSFORM,
  MODULE_OPTIONS_TOKEN,
} from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql.module-definition.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";
import type { GraphQLSchemaTransform } from "./types/graphql-schema-transform.type.js";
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
      imports: [graphqlOptionsModule, DiscoveryModule],
      inject: [DiscoveryService, MODULE_OPTIONS_TOKEN, GRAPHQL_RUNTIME_MODE],
      useFactory: (
        discovery: DiscoveryService,
        options?: GraphQLModuleOptions | null,
        isRuntimeMode?: boolean | null,
      ) => {
        const resolvedOptions = { ...options };
        delete resolvedOptions.debug;
        // Nest preview skips feature factories. In runtime mode all instances are ready by onModuleInit.
        const transforms = isRuntimeMode
          ? discovery
              .getProviders()
              .filter((provider) => provider.token === GRAPHQL_SCHEMA_TRANSFORM)
          : [];
        return {
          path: "/graphql",
          useGlobalPrefix: true,
          autoSchemaFile: isRuntimeMode ? "schema.gql" : true,
          sortSchema: true,
          graphiql: true,
          transformAutoSchemaFile: transforms.length > 0,
          ...resolvedOptions,
          async transformSchema(schema: GraphQLSchema) {
            for (const provider of transforms) {
              const transform: GraphQLSchemaTransform = provider.instance;
              schema = await transform(schema);
            }
            applyDefaultFieldComplexity(schema);
            return (await resolvedOptions.transformSchema?.(schema)) ?? schema;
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
