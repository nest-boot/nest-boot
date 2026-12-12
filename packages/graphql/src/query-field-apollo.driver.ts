import { ApolloDriver, type ApolloDriverConfig } from "@nestjs/apollo";
import { Inject, Injectable } from "@nestjs/common";
import { DiscoveryService, ModulesContainer } from "@nestjs/core";
import { type GraphQLSchema, lexicographicSortSchema } from "graphql";

import { GRAPHQL_RUNTIME_MODE } from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import { GraphQLQueryFieldFeature } from "./graphql-query-field-feature.js";
import { configureQuerySchema } from "./utils/configure-query-schema.util.js";
import { prepareQuerySchema } from "./utils/prepare-query-schema.util.js";

/** Applies registered field features to the SDL and prepares the executable resolvers. */
@Injectable()
export class QueryFieldApolloDriver extends ApolloDriver {
  constructor(
    modulesContainer: ModulesContainer,
    private readonly discoveryService: DiscoveryService,
    private readonly graphQLExceptionFilter: GraphQLExceptionFilter,
    @Inject(GRAPHQL_RUNTIME_MODE)
    private readonly isRuntimeMode: boolean | null,
  ) {
    super(modulesContainer);
  }

  /**
   * Builds the schema exposed by Nest's GraphQLSchemaHost and Apollo Server.
   * @param options - Application and driver configuration.
   * @returns The executable schema with prepared query arguments.
   */
  override async generateSchema(
    options: ApolloDriverConfig,
  ): Promise<GraphQLSchema> {
    const features = this.isRuntimeMode
      ? this.discoveryService
          .getProviders()
          .filter((provider) => provider.token === GraphQLQueryFieldFeature)
          .map((provider) => provider.instance as GraphQLQueryFieldFeature)
      : [];
    const path =
      typeof options.autoSchemaFile === "object"
        ? options.autoSchemaFile.path
        : options.autoSchemaFile;
    const runtimeTransform =
      features.length > 0 &&
      typeof path === "string" &&
      path.length > 0 &&
      !options.transformAutoSchemaFile
        ? options.transformSchema
        : undefined;
    const schema = await this.graphQlFactory.generateSchema({
      ...options,
      transformAutoSchemaFile:
        features.length > 0 || options.transformAutoSchemaFile,
      async transformSchema(source) {
        const configured = configureQuerySchema(source, features);
        if (runtimeTransform || !options.transformSchema) {
          return configured;
        }
        return (await options.transformSchema(configured)) ?? configured;
      },
    });

    // At this boundary Nest has finished generating the SDL. Only the
    // executable schema is passed to a runtime-only application transform.
    const transformed = (await runtimeTransform?.(schema)) ?? schema;
    const prepared = prepareQuerySchema(
      transformed,
      features,
      this.graphQLExceptionFilter,
    );
    return runtimeTransform && options.sortSchema
      ? lexicographicSortSchema(prepared)
      : prepared;
  }
}
