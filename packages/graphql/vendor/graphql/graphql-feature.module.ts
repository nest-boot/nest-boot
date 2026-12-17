import { Module } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import { GraphQLFeatureOptions } from "./interfaces/graphql-feature-options.interface.js";
import { BaseExplorerService } from "./services/base-explorer.service.js";

export const GRAPHQL_FEATURE = Symbol("GRAPHQL_FEATURE");

@Module({})
export class GraphQLFeatureModule {}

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
