import { createRule } from "../utils/createRule.js";
import {
  getOptionalParserServices,
  typeInheritsDatabaseClass,
} from "../utils/database.js";

export default createRule<[], "construction">({
  name: "database-no-entity-construction",
  meta: {
    type: "problem",
    docs: {
      description: "disallow constructing BaseEntity subclasses with new",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      construction:
        "Use repository.create() so the current connection generates the ID. Pass { persist: false } for a draft.",
    },
  },
  create(context) {
    const services = getOptionalParserServices(context.sourceCode);
    if (!services) {
      return {};
    }
    const { checker, esTreeNodeToTSNodeMap } = services;
    return {
      NewExpression(node) {
        const instance = checker.getTypeAtLocation(
          esTreeNodeToTSNodeMap.get(node),
        );
        if (typeInheritsDatabaseClass(instance, checker, "BaseEntity")) {
          context.report({ node, messageId: "construction" });
        }
      },
    };
  },
});
