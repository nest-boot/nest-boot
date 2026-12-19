import { AST_NODE_TYPES, ASTUtils } from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import { getOptionalParserServices } from "../utils/database.js";
import { isMikroOrmEntityManagerMethod } from "../utils/database-repository.js";

export default createRule<[], "mutation">({
  name: "database-no-session-context-mutation",
  meta: {
    type: "problem",
    docs: {
      description:
        "disallow changing the session of an existing MikroORM EntityManager",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      mutation:
        "EntityManager.{{method}}() changes the session while retaining managed entities. Use em.fork({ session }) before the transaction and run the scoped work on that fork.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    const services = getOptionalParserServices(source);
    if (!services) {
      return {};
    }
    return {
      CallExpression(node) {
        if (node.callee.type !== AST_NODE_TYPES.MemberExpression) {
          return;
        }
        const method = ASTUtils.getPropertyName(
          node.callee,
          source.getScope(node.callee),
        );
        if (
          method !== "setSessionContext" &&
          method !== "clearSessionContext"
        ) {
          return;
        }
        const call = services.esTreeNodeToTSNodeMap.get(node);
        const declaration =
          services.checker.getResolvedSignature(call)?.declaration;
        if (declaration && isMikroOrmEntityManagerMethod(declaration)) {
          context.report({
            node: node.callee.property,
            messageId: "mutation",
            data: { method },
          });
        }
      },
    };
  },
});
