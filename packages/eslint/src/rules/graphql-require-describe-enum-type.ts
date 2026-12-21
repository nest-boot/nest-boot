import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import { getImportedName } from "../utils/imports.js";
import {
  findPropertyWithSpreads,
  hasOpaqueSpread,
  localEnumDeclaration,
  resolveConstExpression,
  resolveFeatureEnums,
} from "./graphql-require-description/ast-helpers.js";

const graphql = "@nest-boot/graphql";

export default createRule({
  name: "graphql-require-describe-enum-type",
  meta: {
    type: "problem",
    docs: {
      description:
        "require describeEnumType beside static GraphQL enums and register the enum directly",
      recommended: true,
    },
    schema: [],
    messages: {
      staticOptions:
        "Move static GraphQL options to describeEnumType in the enum file and pass the enum itself to GraphQLModule.forFeature.",
      location:
        "Call describeEnumType at module scope after declaring the enum in this file so Vite reloads both together.",
      duplicate:
        "Call describeEnumType only once for this enum. Repeated declarations throw during module evaluation.",
      missing:
        "Call describeEnumType for this enum before registering it with GraphQLModule.forFeature.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    const reported = new Set<TSESTree.ObjectExpression>();
    const described = new Set<TSESTree.Node>();
    const registrations = new Map<TSESTree.Node, TSESTree.Node>();

    /**
     * Reports static configuration objects, ignoring dynamic contributions.
     * @param entry - Options expression or reference.
     */
    function checkOptions(entry: TSESTree.Node): void {
      const options = resolveConstExpression(source, entry);
      if (
        options.type !== AST_NODE_TYPES.ObjectExpression ||
        reported.has(options) ||
        findPropertyWithSpreads(source, options, "values")
      ) {
        return;
      }
      if (
        !findPropertyWithSpreads(source, options, "valuesMap") &&
        (hasOpaqueSpread(source, options) ||
          !findPropertyWithSpreads(source, options, "type"))
      ) {
        return;
      }
      reported.add(options);
      context.report({ node: options, messageId: "staticOptions" });
    }

    return {
      CallExpression(node) {
        if (
          getImportedName(source, graphql, node.callee) === "describeEnumType"
        ) {
          const ref = node.arguments[0];
          const def = ref && localEnumDeclaration(source, ref);
          if (
            !def ||
            def.range[1] > node.range[0] ||
            node.parent.type !== AST_NODE_TYPES.ExpressionStatement ||
            node.parent.parent.type !== AST_NODE_TYPES.Program
          ) {
            context.report({ node, messageId: "location" });
          } else if (described.has(def)) {
            context.report({ node, messageId: "duplicate" });
          } else {
            described.add(def);
          }
          return;
        }
        for (const entry of resolveFeatureEnums(source, node)) {
          if (!entry) {
            continue;
          }
          const def = localEnumDeclaration(source, entry);
          if (def?.type === AST_NODE_TYPES.TSEnumDeclaration) {
            registrations.set(def, entry);
          } else if (!def || !described.has(def)) {
            checkOptions(entry);
          }
        }
      },
      ObjectExpression(node) {
        if (
          context.filename.endsWith(".enum.ts") &&
          node.parent.type === AST_NODE_TYPES.VariableDeclarator &&
          findPropertyWithSpreads(source, node, "type") &&
          findPropertyWithSpreads(source, node, "valuesMap")
        ) {
          checkOptions(node);
        }
      },
      "Program:exit"() {
        for (const [def, entry] of registrations) {
          if (!described.has(def)) {
            context.report({ node: entry, messageId: "missing" });
          }
        }
      },
    };
  },
});
