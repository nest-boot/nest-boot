import type { GraphQLSchema } from "graphql";

/** Extend this class and register the transformer as a singleton Nest provider. */
export abstract class GraphQLSchemaTransformer {
  /**
   * Transforms one schema during schema generation.
   * @param schema - The schema returned by the preceding transform.
   * @returns The transformed schema.
   */
  abstract transform(
    schema: GraphQLSchema,
  ): GraphQLSchema | Promise<GraphQLSchema>;
}
