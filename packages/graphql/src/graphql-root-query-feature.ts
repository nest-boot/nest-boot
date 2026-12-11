import type { GraphQLField, GraphQLResolveInfo } from "graphql";

/** Provide this token to extend code-first root queries in one Nest application. */
export abstract class GraphQLRootQueryFeature {
  /**
   * Configures a root query during schema generation.
   * @param field - The field and its generated arguments.
   * @param returnType - The class supplied by the resolver's return type function.
   */
  abstract configure(
    field: GraphQLField<unknown, unknown>,
    returnType: unknown,
  ): void;

  /**
   * Returns an optional argument transform to run before Nest guards and pipes.
   * Return the original arguments when unchanged, or a new object to reprice before execution.
   * @param field - The executable root field configured by the schema features.
   * @returns The transform for this field, when enabled.
   */
  prepareArgs?(
    field: GraphQLField<unknown, unknown>,
  ):
    | ((
        args: Record<string, unknown>,
        info: GraphQLResolveInfo,
      ) => Promise<Record<string, unknown>>)
    | undefined;
}
