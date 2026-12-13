import { AST_NODE_TYPES, ESLintUtils } from "@typescript-eslint/utils";
import ts from "typescript";

import { createRule } from "../utils/createRule.js";
import { findEnclosingPackage } from "../utils/package-origin.js";

const submissionMethods = new Set(["add", "addBulk", "upsertJobScheduler"]);

export default createRule({
  name: "queue-prefer-job",
  meta: {
    type: "problem",
    docs: {
      description: "require submitting queue work through typed job providers",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      preferJob:
        "Queue.{{method}} bypasses job validation and defaults. Inject the job provider and use its {{method}} method.",
    },
  },
  create(context) {
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();

    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type !== AST_NODE_TYPES.MemberExpression ||
          (!callee.computed && !submissionMethods.has(callee.property.name))
        ) {
          return;
        }

        const declaration = checker
          .getResolvedSignature(services.esTreeNodeToTSNodeMap.get(node))
          ?.getDeclaration();
        if (
          declaration &&
          ts.isMethodDeclaration(declaration) &&
          ts.isIdentifier(declaration.name) &&
          submissionMethods.has(declaration.name.text) &&
          ts.isClassDeclaration(declaration.parent) &&
          declaration.parent.name?.text === "Queue" &&
          findEnclosingPackage(declaration.getSourceFile().fileName)?.name ===
            "bullmq"
        ) {
          context.report({
            node: callee.property,
            messageId: "preferJob",
            data: { method: declaration.name.text },
          });
        }
      },
    };
  },
});
