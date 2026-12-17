import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Inject, Logger, Module, type OnModuleInit } from "@nestjs/common";
import {
  APP_FILTER,
  DiscoveryModule,
  DiscoveryService,
  MetadataScanner,
} from "@nestjs/core";
import { InitializeOnPreviewAllowlist } from "@nestjs/core/inspector/index.js";

import { ApolloDriver, type ApolloDriverConfig } from "#engine/apollo/index.js";
import {
  GRAPHQL_MODULE_OPTIONS,
  GraphQLFactory,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaHost,
  ResolverDecoratorHost,
} from "#engine/graphql/index.js";
import { isolateDefaultValues } from "#engine/graphql/schema-builder/helpers/clone-default-value.helper.js";
import {
  ResolversExplorerService,
  ScalarsExplorerService,
} from "#engine/graphql/services/index.js";

import { MODULE_OPTIONS_TOKEN } from "./graphql.constants.js";
import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./graphql.module-definition.js";
import { GraphQLSchemaTransformer } from "./graphql-schema-transformer.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";
import { configureQuerySchema } from "./utils/configure-query-schema.util.js";
import { prepareQuerySchema } from "./utils/prepare-query-schema.util.js";

// Nest skips these providers in Nest preview mode. The schema still builds in memory.
const graphqlOptionsModule = {
  module: class GraphQLOptionsModule {},
  imports: [ConfigModule],
  providers: [
    Logger,
    GraphQLExceptionFilter,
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
        graphiql: true,
        ...options,
        autoSchemaFile: options?.autoSchemaFile ?? "schema.gql",
        debug: options?.debug ?? configService.get("NODE_ENV") !== "production",
      }),
    },
  ],
  exports: [MODULE_OPTIONS_TOKEN, GraphQLExceptionFilter],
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
    ApolloDriver,
    {
      provide: GRAPHQL_MODULE_OPTIONS,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (
        options: GraphQLModuleOptions | null,
      ): ApolloDriverConfig => {
        if (!options) {
          return { autoSchemaFile: true };
        }
        const config = { ...options };
        delete config.debug;
        return config;
      },
    },
    { provide: APP_FILTER, useExisting: GraphQLExceptionFilter },
  ],
  exports: [graphqlOptionsModule, GraphQLSchemaHost, ResolverDecoratorHost],
})
export class GraphQLCoreModule implements OnModuleInit {
  constructor(
    private readonly graphQLFactory: GraphQLFactory,
    private readonly graphQLSchemaHost: GraphQLSchemaHost,
    private readonly apolloDriver: ApolloDriver,
    private readonly discoveryService: DiscoveryService,
    private readonly graphQLExceptionFilter: GraphQLExceptionFilter,
    @Inject(GRAPHQL_MODULE_OPTIONS)
    private readonly options: ApolloDriverConfig,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly runtimeOptions: GraphQLModuleOptions | null,
  ) {}

  /** Applies application transforms once before publishing the executable schema. */
  async onModuleInit() {
    const options = this.options;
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

    this.graphQLSchemaHost.schema = isolateDefaultValues(
      prepareQuerySchema(schema, this.graphQLExceptionFilter),
    );
    if (this.runtimeOptions) {
      await this.apolloDriver.start(options, this.graphQLSchemaHost.schema);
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
