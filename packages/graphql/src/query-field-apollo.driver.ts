import { ApolloDriver, type ApolloDriverConfig } from "@nestjs/apollo";
import { Inject, Injectable } from "@nestjs/common";
import { DiscoveryService, ModulesContainer } from "@nestjs/core";
import type { GraphQLSchema } from "graphql";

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
    const schema = await this.graphQlFactory.generateSchema({
      ...options,
      async transformSchema(source) {
        const configured = configureQuerySchema(source, features);
        return (await options.transformSchema?.(configured)) ?? configured;
      },
    });

    return prepareQuerySchema(schema, features, this.graphQLExceptionFilter);
  }
}
