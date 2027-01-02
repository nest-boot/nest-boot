import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import {
  DECORATOR_MODULES,
  DEFINITE_ASSIGNMENT_DECORATORS,
  PERSISTED_CLASS_DECORATORS,
} from "../utils/entity-property/shared.js";
import { getImportedName } from "../utils/imports.js";

export default createRule({
  name: "database-entity-property-definite-assignment",
  meta: {
    type: "suggestion",
    docs: {
      description:
        "require definite assignment assertions on uninitialized entity properties",
      recommended: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      addDefiniteAssignment:
        "Add a definite assignment assertion (!) to uninitialized entity properties, or provide a default initializer with Opt<T>.",
    },
  },
  create(context) {
    const source = context.sourceCode;

    const getDecoratorName = (decorator: TSESTree.Decorator): string | null =>
      decorator.expression.type === AST_NODE_TYPES.CallExpression
        ? getImportedName(
            source,
            DECORATOR_MODULES,
            decorator.expression.callee,
            context.filename,
          )
        : null;

    return {
      ClassDeclaration(node) {
        if (
          !node.decorators.some((decorator) =>
            PERSISTED_CLASS_DECORATORS.has(getDecoratorName(decorator) ?? ""),
          )
        ) {
          return;
        }

        for (const member of node.body.body.filter(
          ASTUtils.isNodeOfType(AST_NODE_TYPES.PropertyDefinition),
        )) {
          if (
            member.static ||
            member.computed ||
            !ASTUtils.isIdentifier(member.key) ||
            member.optional ||
            member.declare ||
            member.value !== null ||
            member.definite ||
            !member.decorators.some((decorator) =>
              DEFINITE_ASSIGNMENT_DECORATORS.has(
                getDecoratorName(decorator) ?? "",
              ),
            )
          ) {
            continue;
          }

          context.report({
            node: member,
            messageId: "addDefiniteAssignment",
            fix: (fixer) => fixer.insertTextAfter(member.key, "!"),
          });
        }
      },
    };
  },
});
