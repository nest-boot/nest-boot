import type { GraphQLSchema } from "graphql";

/** Transforms one application's schema before it is served or printed. */
export type GraphQLSchemaTransform = (
  schema: GraphQLSchema,
) => GraphQLSchema | Promise<GraphQLSchema>;
