import type { GraphQLSchema } from "graphql";

import type { BuildSchemaOptions } from "./interfaces/build-schema-options.interface.js";

/** Extend this class and register the transformer as a singleton Nest provider. */
export abstract class GraphQLSchemaTransformer {
  /**
   * Transforms one schema during schema generation.
   * @param schema - The schema returned by the preceding transform.
   * @param options - Nest code-first schema options, when configured.
   * @returns The transformed schema.
   */
  abstract transform(
    schema: GraphQLSchema,
    options?: BuildSchemaOptions,
  ): GraphQLSchema | Promise<GraphQLSchema>;
}
