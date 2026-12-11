import type { GraphQLFieldConfig, GraphQLResolveInfo } from "graphql";

/** Provide this token to extend code-first query and nested object fields in one Nest application. */
export abstract class GraphQLQueryFieldFeature {
  /**
   * Configures a field during schema generation.
   * @param field - The field and its generated arguments.
   * @param name - Public field name.
   * @param returnType - The class supplied by the resolver's return type function.
   * @param parentType - Name of the field's declaring GraphQL type.
   * @returns A new configuration, or undefined to keep the current field.
   */
  abstract configure(
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    name: string,
    returnType: unknown,
    parentType: string,
  ): GraphQLFieldConfig<unknown, unknown> | undefined;

  /**
   * Returns an optional argument transform to run before Nest guards and pipes.
   * Return the original arguments when unchanged, or a new object to reprice before execution.
   * @param field - The executable field configured by the schema features.
   * @param name - Public field name.
   * @param parentType - Name of the field's declaring GraphQL type.
   * @returns The transform for this field, when enabled.
   */
  prepareArgs?(
    field: Readonly<GraphQLFieldConfig<unknown, unknown>>,
    name: string,
    parentType: string,
  ):
    | ((
        args: Record<string, unknown>,
        info: GraphQLResolveInfo,
      ) => Promise<Record<string, unknown>>)
    | undefined;
}
