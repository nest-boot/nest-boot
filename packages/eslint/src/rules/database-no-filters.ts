import { AST_NODE_TYPES, ASTUtils } from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import {
  collectLeafTypes,
  ENTITY_DECORATOR_MODULES,
  getOptionalParserServices,
  isBoundImportedSymbol,
} from "../utils/database.js";
import { restrictDatabaseMethods } from "../utils/database-method.js";
import { findEnclosingPackage } from "../utils/imports.js";

const methods = new Set([
  "addFilter",
  "setFilterParams",
  "applyFilters",
  "filters",
]);

export default createRule<[], "restricted">({
  name: "database-no-filters",
  meta: {
    type: "problem",
    docs: {
      description: "disallow implicit MikroORM filters",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      restricted:
        "MikroORM filters can change which rows a query returns and are disabled by GraphQL connections. Use explicit where conditions for business rules and RLS for row isolation.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    const services = getOptionalParserServices(source);
    return {
      ...restrictDatabaseMethods(context, methods, () => true),
      Decorator(node) {
        const call = node.expression;
        if (
          call.type === AST_NODE_TYPES.CallExpression &&
          isBoundImportedSymbol(
            source,
            call.callee,
            ENTITY_DECORATOR_MODULES,
            "Filter",
            context.filename,
          )
        ) {
          context.report({ node, messageId: "restricted" });
        }
      },
      Property(node) {
        if (
          !services ||
          node.parent.type !== AST_NODE_TYPES.ObjectExpression ||
          ASTUtils.getPropertyName(node) !== "filters" ||
          (node.value.type === AST_NODE_TYPES.Literal &&
            node.value.value === false)
        ) {
          return;
        }
        // Resolve the option declaration to avoid matching GraphQL inputs and Nest enhancers.
        const options = services.checker.getContextualType(
          services.esTreeNodeToTSNodeMap.get(node.parent),
        );
        if (
          options &&
          collectLeafTypes(options).some((type) =>
            type
              .getProperty("filters")
              ?.declarations?.some((decl) =>
                findEnclosingPackage(
                  decl.getSourceFile().fileName,
                )?.name.startsWith("@mikro-orm/"),
              ),
          )
        ) {
          context.report({ node: node.key, messageId: "restricted" });
        }
      },
    };
  },
});
