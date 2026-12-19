import type { OperationArguments } from "@nest-boot/graphql";
import {
  type DocumentNode,
  type FieldNode,
  getNamedType,
  type GraphQLCompositeType,
  GraphQLError,
  type GraphQLSchema,
  isAbstractType,
  isCompositeType,
  Kind,
  type OperationDefinitionNode,
  OperationTypeNode,
  type VariableValues,
} from "graphql";
import {
  collectFields,
  collectSubfields,
  type FieldDetailsList,
} from "graphql/execution/collectFields.js";

import { estimateFieldCost } from "./estimate-field-cost.util.js";

const MAX_ANALYSIS_FIELDS = 10_000;

/**
 * Prices a validated operation using the same response keys as GraphQL execution.
 * @param schema - Executable schema.
 * @param document - Document containing the operation and its named fragments.
 * @param operation - Operation selected by Yoga.
 * @param variables - Coerced variables including defaults.
 * @param fields - Arguments prepared for this execution.
 * @param defaultComplexity - Cost of an unconfigured leaf.
 * @returns Maximum cost across compatible concrete selections.
 * @throws {GraphQLError} If the traversal exceeds the work limit.
 */
export function calculateComplexity(
  schema: GraphQLSchema,
  document: DocumentNode,
  operation: OperationDefinitionNode,
  variables: VariableValues,
  fields: OperationArguments,
  defaultComplexity: number,
): number {
  const root = schema.getRootType(operation.operation);
  if (!root) {
    return 0;
  }
  const fragments = Object.fromEntries(
    document.definitions.flatMap((definition) =>
      definition.kind === Kind.FRAGMENT_DEFINITION
        ? [[definition.name.value, { definition }] as const]
        : [],
    ),
  );
  // Scope memoization to this pass. Prepared arguments and subscription events
  // can change costs even when the document and field nodes are identical.
  const costs = new Map<string, number>();
  const ids = new Map<FieldNode, number>();
  const identify = ({ node }: { node: FieldNode }) => {
    if (!ids.has(node)) {
      ids.set(node, ids.size);
    }
    return ids.get(node);
  };
  let remaining = MAX_ANALYSIS_FIELDS;

  /**
   * Sums fields that execute together, including all fragments for this type.
   * @param type - Parent type at this selection.
   * @param nodes - Merged parent fields, empty at the operation root.
   * @returns Cost of this selection set.
   */
  function price(type: GraphQLCompositeType, nodes: FieldDetailsList): number {
    const key = type.name + ":" + nodes.map(identify).join(",");
    const cached = costs.get(key);
    if (cached !== undefined) {
      return cached;
    }
    let total = 0;
    if (isAbstractType(type)) {
      // A single object cannot combine expensive fields from different implementations.
      for (const concrete of schema.getPossibleTypes(type)) {
        total = Math.max(total, price(concrete, nodes));
      }
    } else {
      const { groupedFieldSet } = nodes.length
        ? collectSubfields(schema, fragments, variables, type, nodes, false)
        : collectFields(
            schema,
            fragments,
            variables,
            type,
            operation.selectionSet,
            false,
          );
      const rootMutation =
        !nodes.length && operation.operation === OperationTypeNode.MUTATION;
      for (const group of groupedFieldSet.values()) {
        remaining -= group.length;
        if (remaining < 0) {
          throw new GraphQLError(
            "Operation exceeds the complexity analysis limit.",
            {
              extensions: { code: "TOO_MANY_REQUESTS", http: { status: 429 } },
            },
          );
        }
        const field = schema.getField(type, group[0].node.name.value);
        if (!field) {
          continue;
        }
        const target = getNamedType(field.type);
        const childComplexity = isCompositeType(target)
          ? price(target, group)
          : 0;
        const args = fields.get(
          field,
          group.map(({ node }) => node),
          variables,
        );
        total += estimateFieldCost(
          { type, field, args, childComplexity },
          rootMutation,
          defaultComplexity,
        );
      }
    }
    costs.set(key, total);
    return total;
  }
  return price(root, []);
}
