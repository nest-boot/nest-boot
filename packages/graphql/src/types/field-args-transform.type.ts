import type { GraphQLFieldConfig, GraphQLResolveInfo } from "graphql";

type Args = Record<string, unknown>;

/** Prepares effective resolver arguments using the final executable field. */
export type FieldArgsTransform = (
  args: Readonly<Args>,
  info: GraphQLResolveInfo,
  field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
) => Args | Promise<Args>;
