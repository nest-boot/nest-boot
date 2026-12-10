import { GraphQLError } from "graphql";

/**
 * Throws when a caller executes an untransformed code-first schema.
 * @throws {GraphQLError} Always, since the owner enum requires the application's registrations.
 */
export function requireOwnerEnum(): never {
  throw new GraphQLError(
    "CustomFieldOwnerType requires the application's GraphQL schema transform",
  );
}
