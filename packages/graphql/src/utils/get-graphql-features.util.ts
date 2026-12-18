import { ModulesContainer } from "@nestjs/core";

import { GRAPHQL_FEATURE } from "../graphql.constants.js";
import type { GraphQLFeatureOptions } from "../interfaces/graphql-feature-options.interface.js";

/**
 * Collect feature definitions from this Nest application.
 * @param container Nest modules for this application.
 * @returns Feature declarations registered in this application.
 */
export function getGraphQLFeatures(container: ModulesContainer) {
  const features: GraphQLFeatureOptions[] = [];
  for (const module of container.values()) {
    const options = module.providers.get(GRAPHQL_FEATURE)?.instance;
    if (options) {
      features.push(options);
    }
  }
  return features;
}
