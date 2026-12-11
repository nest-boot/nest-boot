import type { GraphQLFieldConfig, GraphQLResolveInfo } from "graphql";

/** Provide this token to extend code-first root queries in one Nest application. */
export abstract class GraphQLRootQueryFeature {
  /**
   * Configures a root query during schema generation.
   * @param field - The field and its generated arguments.
   * @param name - Public query field name.
   * @param returnType - The class supplied by the resolver's return type function.
   * @returns A new configuration, or undefined to keep the current field.
   */
  abstract configure(
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    name: string,
    returnType: unknown,
  ): GraphQLFieldConfig<unknown, unknown> | undefined;

  /**
   * Returns an optional argument transform to run before Nest guards and pipes.
   * Return the original arguments when unchanged, or a new object to reprice before execution.
   * @param field - The executable root field configured by the schema features.
   * @param name - Public query field name.
   * @returns The transform for this field, when enabled.
   */
  prepareArgs?(
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    name: string,
  ):
    | ((
        args: Record<string, unknown>,
        info: GraphQLResolveInfo,
      ) => Promise<Record<string, unknown>>)
    | undefined;
}
