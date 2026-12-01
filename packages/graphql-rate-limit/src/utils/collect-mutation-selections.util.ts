import { collectFields } from "graphql/execution/collectFields.js";
import {
  type DocumentNode,
  type FieldNode,
  getVariableValues,
  type GraphQLSchema,
  Kind,
  type OperationDefinitionNode,
} from "graphql/index.js";

/**
 * Collects root mutation fields as execution does, one per response key.
 * @param schema - The request schema.
 * @param document - The validated request document.
 * @param operation - The selected mutation.
 * @param variables - The request variables.
 * @returns Root selections that can be identified separately from nested fields.
 */
export function collectMutationSelections(
  schema: GraphQLSchema,
  document: DocumentNode,
  operation: OperationDefinitionNode,
  variables: Record<string, unknown>,
): FieldNode[] {
  const mutationType = schema.getMutationType();
  if (!mutationType) {
    return [];
  }

  // Field collection evaluates @include and @skip. Let the complexity
  // estimator handle coercion of field arguments, including custom scalars.
  const directiveVariables = (operation.variableDefinitions ?? []).filter(
    ({ type }) => {
      const variableType = type.kind === Kind.NON_NULL_TYPE ? type.type : type;
      return (
        variableType.kind === Kind.NAMED_TYPE &&
        variableType.name.value === "Boolean"
      );
    },
  );
  const { coerced, errors } = getVariableValues(
    schema,
    directiveVariables,
    variables,
  );
  if (errors) {
    throw errors[0];
  }

  const fragments = Object.fromEntries(
    document.definitions.flatMap((definition) =>
      definition.kind === Kind.FRAGMENT_DEFINITION
        ? [[definition.name.value, definition] as const]
        : [],
    ),
  );
  const fields = collectFields(
    schema,
    fragments,
    coerced,
    mutationType,
    operation.selectionSet,
  );
  return Array.from(fields.values(), ([first, ...rest]) => ({
    ...first,
    selectionSet: first.selectionSet && {
      ...first.selectionSet,
      selections: [
        ...first.selectionSet.selections,
        ...rest.flatMap((node) => node.selectionSet?.selections ?? []),
      ],
    },
  }));
}
