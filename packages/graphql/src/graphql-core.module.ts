import { ConfigModule, ConfigService } from "@nest-boot/config";
import type { OnModuleInit } from "@nestjs/common";
import { Inject, Module } from "@nestjs/common";
import {
  DiscoveryModule,
  DiscoveryService,
  MetadataScanner,
} from "@nestjs/core";
import { InitializeOnPreviewAllowlist } from "@nestjs/core/inspector/index.js";
import type { GraphQLError } from "graphql";

import { ApolloServerService } from "./apollo/services/apollo-server.service.js";
import {
  GRAPHQL_MODULE_OPTIONS,
  OMITTED_APOLLO_OPTIONS,
} from "./graphql.constants.js";
import { GraphQLFactory } from "./graphql.factory.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql.module-definition.js";
import { GraphQLSchemaHost } from "./graphql-schema.host.js";
import { GraphQLSchemaBuilderModule } from "./graphql-schema-builder.module.js";
import { GraphQLSchemaTransformer } from "./graphql-schema-transformer.js";
import type { GraphQLModuleOptions } from "./interfaces/graphql-module-options.interface.js";
import { ResolverDecoratorHost } from "./resolver-decorator-host.js";
import { ResolverValidationService } from "./services/resolver-validation.service.js";
import { ResolversExplorerService } from "./services/resolvers-explorer.service.js";
import { ScalarsExplorerService } from "./services/scalars-explorer.service.js";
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
      ): GraphQLModuleOptions => {
        const { isProduction } = configService;
        const resolved = {
          path: "/graphql",
          useGlobalPrefix: true,
          ...options,
          maxRecursiveSelections: options?.maxRecursiveSelections ?? 10_000,
          autoSchemaFile: options?.autoSchemaFile ?? "schema.gql",
          debug: options?.debug ?? !isProduction,
          graphiql: options?.graphiql ?? !isProduction,
          introspection: options?.introspection ?? !isProduction,
        };
        for (const key of OMITTED_APOLLO_OPTIONS) {
          Reflect.deleteProperty(resolved, key);
        }
        return resolved;
      },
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
    ResolverValidationService,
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
    this.graphQLSchemaHost.schema = prepareQuerySchema(
      schema,
      options.debug,
      options.fieldResolver,
      resolverErrors,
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
