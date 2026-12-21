import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import { getImportedName } from "../utils/imports.js";
import {
  findPropertyWithSpreads,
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
        "Pass a TypeScript enum declared in this file to describeEnumType. Call it at module scope after the enum declaration.",
      duplicate:
        "Call describeEnumType only once for this enum. Repeated declarations throw during module evaluation.",
      missing:
        "Call describeEnumType for this enum before registering it with GraphQLModule.forFeature.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    const described = new Set<TSESTree.TSEnumDeclaration>();
    const registrations = new Map<TSESTree.TSEnumDeclaration, TSESTree.Node>();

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
          if (def) {
            registrations.set(def, entry);
            continue;
          }
          const options = resolveConstExpression(source, entry);
          if (
            options.type === AST_NODE_TYPES.ObjectExpression &&
            findPropertyWithSpreads(source, options, "valuesMap")
          ) {
            context.report({ node: entry, messageId: "staticOptions" });
          }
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
