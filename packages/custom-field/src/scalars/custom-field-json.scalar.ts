import { GraphQLError, GraphQLScalarType, Kind, type ValueNode } from "graphql";
import { GraphQLJSON } from "graphql-type-json";

import {
  CUSTOM_FIELD_JSON_DEPTH_ERROR,
  CUSTOM_FIELD_MAX_JSON_DEPTH,
} from "../custom-field.constants.js";

/**
 * @param node - Literal about to be decoded by the JSON scalar.
 * @param remaining - Number of additional containers allowed on the current path.
 */
function checkLiteralDepth(node: ValueNode, remaining: number): void {
  if (node.kind !== Kind.LIST && node.kind !== Kind.OBJECT) {
    return;
  }
  if (remaining === 0) {
    throw new GraphQLError(CUSTOM_FIELD_JSON_DEPTH_ERROR, { nodes: node });
  }
  if (node.kind === Kind.LIST) {
    for (const item of node.values) {
      checkLiteralDepth(item, remaining - 1);
    }
  } else {
    for (const field of node.fields) {
      checkLiteralDepth(field.value, remaining - 1);
    }
  }
}

export const customFieldJsonScalar = new GraphQLScalarType({
  ...GraphQLJSON.toConfig(),
  name: "CustomFieldJSON",
  description: `A JSON input value with at most ${String(CUSTOM_FIELD_MAX_JSON_DEPTH)} nested objects or arrays.`,
  parseLiteral(node, variables) {
    // The JSON decoder substitutes variables as-is. The shared schema checks the assembled value.
    checkLiteralDepth(node, CUSTOM_FIELD_MAX_JSON_DEPTH);
    return GraphQLJSON.parseLiteral(node, variables);
  },
});
