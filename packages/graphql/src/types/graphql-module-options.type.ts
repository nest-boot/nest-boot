import type { ApolloDriverConfig } from "#engine/apollo/index.js";

export type GraphQLModuleOptions = Omit<
  ApolloDriverConfig,
  "sortSchema" | "transformAutoSchemaFile"
> & {
  /**
   * Whether to include debug information (stack traces and internal error details)
   * in GraphQL error responses. Defaults to `true` when `NODE_ENV !== "production"`.
   */
  debug?: boolean;
};
