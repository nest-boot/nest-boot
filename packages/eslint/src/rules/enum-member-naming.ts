import { AST_NODE_TYPES } from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";

const memberName = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u;

export default createRule({
  name: "enum-member-naming",
  meta: {
    type: "problem",
    docs: {
      description:
        "require UPPER_SNAKE_CASE enum members with identical string values",
      recommended: true,
    },
    schema: [],
    messages: {
      invalidName:
        'Use UPPER_SNAKE_CASE for enum member "{{name}}" and give it the same string value, for example IN_PROGRESS = "IN_PROGRESS".',
      invalidValue:
        'Declare {{name}} = "{{name}}" so the enum key and stored value match. Map external values at the integration boundary.',
    },
  },
  create(context) {
    return {
      TSEnumMember(node) {
        const name =
          node.id.type === AST_NODE_TYPES.Identifier
            ? node.id.name
            : node.id.value;
        if (!memberName.test(name)) {
          context.report({
            node: node.id,
            messageId: "invalidName",
            data: { name },
          });
          return;
        }
        const value = node.initializer;
        if (value?.type !== AST_NODE_TYPES.Literal || value.value !== name) {
          context.report({
            node: value ?? node,
            messageId: "invalidValue",
            data: { name },
          });
        }
      },
    };
  },
});
