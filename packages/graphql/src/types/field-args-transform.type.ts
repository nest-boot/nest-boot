import type { GraphQLFieldConfig, GraphQLResolveInfo } from "graphql";

type Args = Record<string, unknown>;

/** Prepares arguments from the selected field and variables before a parent value or execution path exists. */
export type FieldArgsTransform = (
  args: Readonly<Args>,
  info: Pick<GraphQLResolveInfo, "fieldNodes" | "variableValues">,
  field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
) => Args | Promise<Args>;
