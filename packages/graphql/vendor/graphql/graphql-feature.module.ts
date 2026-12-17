import { DynamicModule, Module } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import {
  GraphQLFeatureOptions,
  GraphQLFeatureAsyncOptions,
} from "./interfaces/graphql-feature-options.interface.js";
import { BaseExplorerService } from "./services/base-explorer.service.js";

export const GRAPHQL_FEATURE = Symbol("GRAPHQL_FEATURE");

@Module({})
export class GraphQLFeatureModule {
  /** Register types and enums for schemas that include this feature. */
  static forFeature(this: void, options: GraphQLFeatureOptions): DynamicModule {
    return {
      module: GraphQLFeatureModule,
      providers: [{ provide: GRAPHQL_FEATURE, useValue: options }],
    };
  }

  /** Resolve feature declarations through Nest dependency injection. */
  static forFeatureAsync(
    this: void,
    options: GraphQLFeatureAsyncOptions,
  ): DynamicModule {
    return {
      module: GraphQLFeatureModule,
      imports: options.imports,
      providers: [
        {
          provide: GRAPHQL_FEATURE,
          inject: options.inject ?? [],
          useFactory: options.useFactory,
        },
      ],
    };
  }
}

/** Use the same module boundary as the resolvers serving this schema. */
export function getGraphQLFeatures(
  container: ModulesContainer,
  include: Function[] = [],
) {
  const modules = new BaseExplorerService().getModules(
    container,
    include,
    true,
  );
  const features: GraphQLFeatureOptions[] = [];
  for (const module of modules) {
    const options = module.providers.get(GRAPHQL_FEATURE)?.instance;
    if (options) features.push(options);
  }
  return features;
}
