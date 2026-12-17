import { Inject, Injectable } from "@nestjs/common";
import { DiscoveryService, ModulesContainer } from "@nestjs/core";
import type { GraphQLSchema } from "graphql";

import { ApolloDriver, type ApolloDriverConfig } from "#engine/apollo/index.js";

import { GRAPHQL_RUNTIME_MODE } from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import { GraphQLSchemaTransformer } from "./graphql-schema-transformer.js";
import { configureQuerySchema } from "./utils/configure-query-schema.util.js";
import { prepareQuerySchema } from "./utils/prepare-query-schema.util.js";

/** Runs discovered schema transformers and binds argument transforms to executable resolvers. */
@Injectable()
export class SchemaTransformApolloDriver extends ApolloDriver {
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
    const transformers = this.isRuntimeMode ? this.discoverTransformers() : [];
    const schema = await this.graphQlFactory.generateSchema({
      ...options,
      async transformSchema(source) {
        let configured = configureQuerySchema(source);
        for (const transformer of transformers) {
          configured = await transformer.transform(
            configured,
            options.buildSchemaOptions,
          );
        }
        return (await options.transformSchema?.(configured)) ?? configured;
      },
    });

    return prepareQuerySchema(schema, this.graphQLExceptionFilter);
  }

  private discoverTransformers() {
    const transformers = new Set<GraphQLSchemaTransformer>();
    for (const provider of this.discoveryService.getProviders()) {
      const instance: unknown = provider.instance;
      const target = provider.inject ? provider.token : provider.metatype;
      if (
        !(instance instanceof GraphQLSchemaTransformer) &&
        !(
          typeof target === "function" &&
          target.prototype instanceof GraphQLSchemaTransformer
        )
      ) {
        continue;
      }
      if (
        provider.isTransient ||
        !provider.isDependencyTreeStatic() ||
        !(instance instanceof GraphQLSchemaTransformer)
      ) {
        throw new Error(
          `Schema transformer ${String(provider.name)} must be a singleton provider`,
        );
      }
      transformers.add(instance);
    }
    return transformers;
  }
}
