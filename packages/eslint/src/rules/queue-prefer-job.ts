import {
  AST_NODE_TYPES,
  ASTUtils,
  ESLintUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { isTypeReference } from "ts-api-utils";
import type ts from "typescript";

import { createRule } from "../utils/createRule.js";
import { getSymbolOriginName } from "../utils/imports.js";

const submissionMethods = new Set(["add", "addBulk", "upsertJobScheduler"]);

/**
 * Checks instance types, including subclasses, constrained generics and nullable queues.
 * @param type - Type of the object providing the method.
 * @param checker - TypeScript type checker.
 * @returns Whether the object can be a BullMQ queue instance.
 */
function isQueue(type: ts.Type, checker: ts.TypeChecker): boolean {
  const apparent = checker.getApparentType(type);
  if (apparent.isUnionOrIntersection()) {
    return apparent.types.some((part) => isQueue(part, checker));
  }
  const instance = isTypeReference(apparent) ? apparent.target : apparent;
  if (instance.getConstructSignatures().length) {
    return false;
  }
  const symbol = instance.getSymbol();
  return (
    (!!symbol && getSymbolOriginName(symbol, "bullmq") === "Queue") ||
    (instance.getBaseTypes()?.some((base) => isQueue(base, checker)) ?? false)
  );
}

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

    /**
     * Reports a submission method accessed on, or destructured from, a queue.
     * @param node - Member access or destructuring property.
     * @param receiver - Expression or pattern whose type identifies the queue.
     */
    function check(
      node: TSESTree.MemberExpression | TSESTree.Property,
      receiver: TSESTree.Node,
    ) {
      const method = ASTUtils.getPropertyName(
        node,
        node.computed ? context.sourceCode.getScope(node) : undefined,
      );
      if (
        method &&
        submissionMethods.has(method) &&
        isQueue(services.getTypeAtLocation(receiver), checker)
      ) {
        context.report({
          node:
            node.type === AST_NODE_TYPES.MemberExpression
              ? node.property
              : node.key,
          messageId: "preferJob",
          data: { method },
        });
      }
    }

    return {
      MemberExpression(node) {
        check(node, node.object);
      },
      "ObjectPattern > Property"(node: TSESTree.Property) {
        check(node, node.parent);
      },
    };
  },
});
