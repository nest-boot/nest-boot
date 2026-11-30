import { ApolloDriver } from "@nestjs/apollo";
import { type DynamicModule, Global, Logger, Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { GraphQLModule as BaseGraphQLModule } from "@nestjs/graphql";
import type { GraphQLSchema } from "graphql";

import { applyDefaultFieldComplexity } from "./field-complexity-defaults.js";
import { MODULE_OPTIONS_TOKEN } from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import {
  ASYNC_OPTIONS_TYPE,
  BASE_MODULE_OPTIONS_TOKEN,
  ConfigurableModuleClass,
  OPTIONS_TYPE,
} from "./graphql.module-definition.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";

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
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: GraphQLModuleOptions) => {
        return {
          path: "/graphql",
          useGlobalPrefix: true,
          autoSchemaFile: "schema.gql",
          sortSchema: true,
          graphiql: true,
          ...options,
          transformSchema(schema: GraphQLSchema) {
            applyDefaultFieldComplexity(schema);
            return options.transformSchema?.(schema) ?? schema;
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
