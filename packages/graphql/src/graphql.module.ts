import { ApolloDriver } from "@nestjs/apollo";
import { type DynamicModule, Global, Logger, Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { GraphQLModule as BaseGraphQLModule } from "@nestjs/graphql";
import type { GraphQLSchema } from "graphql";

import { MODULE_OPTIONS_TOKEN } from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import {
  ASYNC_OPTIONS_TYPE,
  BASE_MODULE_OPTIONS_TOKEN,
  ConfigurableModuleClass,
  OPTIONS_TYPE,
} from "./graphql.module-definition.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";
import { applyDefaultFieldComplexity } from "./utils/apply-default-field-complexity.util.js";

const GRAPHQL_RUNTIME_MODE = Symbol("GraphQLRuntimeMode");

/**
 * GraphQL module powered by Apollo Server.
 *
 * Wraps `@nestjs/graphql` with Apollo driver, providing schema-first
 * auto-generation, GraphiQL support, and global exception filtering.
 */
@Global()
@Module({
  imports: [
    BaseGraphQLModule.forRootAsync({
      driver: ApolloDriver,
      imports: [
        {
          module: class GraphQLRuntimeProbeModule {},
          providers: [
            {
              provide: GRAPHQL_RUNTIME_MODE,
              useFactory: () => true,
            },
          ],
          exports: [GRAPHQL_RUNTIME_MODE],
        },
      ],
      inject: [MODULE_OPTIONS_TOKEN, GRAPHQL_RUNTIME_MODE],
      useFactory: (
        options?: GraphQLModuleOptions | null,
        isRuntimeMode?: boolean | null,
      ) => {
        const resolvedOptions = options ?? {};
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
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: GraphQLModuleOptions) => options ?? {},
    },
  ],
  exports: [MODULE_OPTIONS_TOKEN],
})
export class GraphQLModule extends ConfigurableModuleClass {
  /**
   * Registers the GraphQLModule with the given options.
   * @param options - Apollo Server configuration options
   * @returns Dynamic module configuration
   */
  static override forRoot(options: typeof OPTIONS_TYPE): DynamicModule {
    return super.forRoot(options);
  }

  /**
   * Registers the GraphQLModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
