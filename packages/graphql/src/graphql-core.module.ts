import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Inject, Module, type OnModuleInit } from "@nestjs/common";
import {
  DiscoveryModule,
  DiscoveryService,
  MetadataScanner,
} from "@nestjs/core";
import { InitializeOnPreviewAllowlist } from "@nestjs/core/inspector/index.js";
import type { GraphQLError } from "graphql";

import { ApolloServerService } from "#engine/apollo/services/apollo-server.service.js";
import {
  GRAPHQL_MODULE_OPTIONS,
  GraphQLFactory,
  type GraphQLModuleOptions,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaHost,
  ResolverDecoratorHost,
} from "#engine/graphql/index.js";
import { isolateDefaultValues } from "#engine/graphql/schema-builder/helpers/clone-graphql-value.helper.js";
import {
  ResolversExplorerService,
  ScalarsExplorerService,
} from "#engine/graphql/services/index.js";

import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql.module-definition.js";
import { GraphQLSchemaTransformer } from "./graphql-schema-transformer.js";
import { configureQuerySchema } from "./utils/configure-query-schema.util.js";
import { createErrorFormatter } from "./utils/create-error-formatter.util.js";
import { prepareQuerySchema } from "./utils/prepare-query-schema.util.js";
import { toGraphQLError } from "./utils/to-graphql-error.util.js";
import { toGraphQLRequestError } from "./utils/to-graphql-request-error.util.js";

// Nest skips these providers in Nest preview mode. The schema still builds in memory.
const graphqlOptionsModule = {
  module: class GraphQLOptionsModule {},
  imports: [ConfigModule],
  providers: [
    {
      provide: GRAPHQL_MODULE_OPTIONS,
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
        maxRecursiveSelections: options?.maxRecursiveSelections ?? 10_000,
        autoSchemaFile: options?.autoSchemaFile ?? "schema.gql",
        debug: options?.debug ?? configService.get("NODE_ENV") !== "production",
      }),
    },
  ],
  exports: [GRAPHQL_MODULE_OPTIONS],
};

/** Builds the application schema and starts Apollo once per Nest container. */
@Module({
  imports: [graphqlOptionsModule, DiscoveryModule, GraphQLSchemaBuilderModule],
  providers: [
    MetadataScanner,
    GraphQLFactory,
    ResolversExplorerService,
    ScalarsExplorerService,
    GraphQLSchemaHost,
    ResolverDecoratorHost,
    ApolloServerService,
  ],
  exports: [graphqlOptionsModule, GraphQLSchemaHost, ResolverDecoratorHost],
})
export class GraphQLCoreModule implements OnModuleInit {
  constructor(
    private readonly graphQLFactory: GraphQLFactory,
    private readonly graphQLSchemaHost: GraphQLSchemaHost,
    private readonly apolloServerService: ApolloServerService,
    private readonly discoveryService: DiscoveryService,
    @Inject(GRAPHQL_MODULE_OPTIONS)
    private readonly runtimeOptions: GraphQLModuleOptions | null,
  ) {}

  /** Applies application transforms once before publishing the executable schema. */
  async onModuleInit() {
    const options: GraphQLModuleOptions = this.runtimeOptions ?? {
      autoSchemaFile: true,
    };
    const transformers = this.runtimeOptions ? this.discoverTransformers() : [];
    const schema = await this.graphQLFactory.generateSchema({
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

    const resolverErrors = new WeakSet<GraphQLError>();
    this.graphQLSchemaHost.schema = isolateDefaultValues(
      prepareQuerySchema(
        schema,
        options.debug,
        options.fieldResolver,
        resolverErrors,
      ),
    );
    if (this.runtimeOptions) {
      await this.apolloServerService.start(
        {
          ...options,
          formatError: createErrorFormatter(options, resolverErrors),
        },
        this.graphQLSchemaHost.schema,
        (error) => toGraphQLError(error, options.debug),
        (error) => toGraphQLRequestError(error, options.debug),
      );
    }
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

InitializeOnPreviewAllowlist.add(GraphQLCoreModule);
