import { GraphQLError, Kind } from "graphql/index.js";

/**
 * Checks whether an error came from GraphQL variable coercion.
 * @param error - The thrown value to inspect.
 * @returns Whether the error is a variable coercion error.
 */
export function isVariableCoercionError(error: unknown): error is GraphQLError {
  if (!(error instanceof GraphQLError) || error.nodes?.length !== 1) {
    return false;
  }

  const [node] = error.nodes;
  if (node.kind !== Kind.VARIABLE_DEFINITION) {
    return false;
  }

  const variableName = node.variable.name.value;
  return (
    error.message.startsWith(`Variable "$${variableName}" has invalid value`) ||
    error.message.startsWith(
      `Variable "$${variableName}" got invalid value `,
    ) ||
    error.message.startsWith(`Variable "$${variableName}" of required type `) ||
    error.message.startsWith(`Variable "$${variableName}" of non-null type `)
  );
}
