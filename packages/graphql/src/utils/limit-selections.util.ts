import {
  GraphQLError,
  Kind,
  type SelectionSetNode,
  type ValidationRule,
} from "graphql";

/**
 * Count each spread and its expanded selections, reusing each fragment's size.
 * @param limit - Maximum selections allowed per operation.
 * @returns A validation rule for the current schema.
 */
export function limitSelections(limit: number): ValidationRule {
  return (context) => {
    const sizes = new Map<string, number>();
    const count = (set: SelectionSetNode): number => {
      let size = set.selections.length;
      for (const node of set.selections) {
        if (size > limit) {
          break;
        }
        if (node.kind === Kind.FRAGMENT_SPREAD) {
          const name = node.name.value;
          const fragment = context.getFragment(name);
          if (fragment && !sizes.has(name)) {
            // GraphQL reports fragment cycles separately.
            sizes.set(name, 0);
            sizes.set(name, count(fragment.selectionSet));
          }
          size += sizes.get(name) ?? 0;
        } else if (node.selectionSet) {
          size += count(node.selectionSet);
        }
      }
      return size;
    };
    return {
      OperationDefinition(node) {
        if (count(node.selectionSet) > limit) {
          context.reportError(
            new GraphQLError(
              `Operation exceeds the limit of ${String(limit)} recursive selections.`,
              {
                nodes: node,
                extensions: {
                  validationErrorCode: "MAX_RECURSIVE_SELECTIONS_EXCEEDED",
                },
              },
            ),
          );
        }
      },
    };
  };
}
