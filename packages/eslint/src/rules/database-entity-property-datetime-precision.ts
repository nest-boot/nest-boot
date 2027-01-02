import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import { isEntityClass } from "../utils/entity-property/decorator-helpers.js";
import {
  CORE_MODULE,
  DECORATOR_MODULES,
  isCallDecorator,
  isStaticOrPrivateIdentifierMember,
  PROPERTY_LIKE_DECORATORS,
} from "../utils/entity-property/shared.js";
import { getImportedName } from "../utils/imports.js";

export default createRule({
  name: "database-entity-property-datetime-precision",
  meta: {
    type: "problem",
    docs: {
      description:
        "require millisecond or coarser precision for MikroORM datetime columns",
      recommended: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      missingPrecision:
        "Set length: 3 to store datetime values at millisecond precision.",
      excessPrecision:
        "JavaScript Date cannot preserve more than three fractional digits. Review the column before reducing its precision.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    const decoratorName = (node: TSESTree.Node) =>
      getImportedName(source, DECORATOR_MODULES, node);
    const coreName = (node: TSESTree.Node) =>
      getImportedName(source, CORE_MODULE, node);

    const checkOptions = (options: TSESTree.ObjectExpression) => {
      let type: TSESTree.Property | undefined;
      let length: TSESTree.Property | undefined;
      for (const option of options.properties) {
        if (option.type === AST_NODE_TYPES.SpreadElement) {
          return;
        }
        const key = ASTUtils.getPropertyName(option, source.getScope(option));
        if (key === null || key === "columnType" || key === "columnTypes") {
          return;
        }
        if (key === "type") {
          type = option;
        }
        if (key === "length") {
          length = option;
        }
      }
      if (!type) {
        return;
      }
      const target =
        type.value.type === AST_NODE_TYPES.NewExpression
          ? type.value.callee
          : type.value;
      const datetime =
        target.type === AST_NODE_TYPES.MemberExpression &&
        coreName(target.object) === "t" &&
        ASTUtils.getPropertyName(target) === "datetime";
      if (!datetime && coreName(target) !== "DateTimeType") {
        return;
      }

      if (!length) {
        context.report({
          node: type,
          messageId: "missingPrecision",
          fix: (fixer) => fixer.insertTextAfter(type, ", length: 3"),
        });
        return;
      }
      const precision = ASTUtils.getStaticValue(
        length.value,
        source.getScope(length),
      )?.value;
      if (typeof precision === "number" && precision > 3) {
        context.report({ node: length, messageId: "excessPrecision" });
      }
    };

    return {
      ClassDeclaration(node) {
        if (!isEntityClass({ decoratorName }, node)) {
          return;
        }
        for (const member of node.body.body) {
          if (
            member.type !== AST_NODE_TYPES.PropertyDefinition ||
            isStaticOrPrivateIdentifierMember(member)
          ) {
            continue;
          }
          for (const decorator of member.decorators) {
            if (!isCallDecorator(decorator)) {
              continue;
            }
            const {
              callee,
              arguments: [options],
            } = decorator.expression;
            if (
              options?.type === AST_NODE_TYPES.ObjectExpression &&
              PROPERTY_LIKE_DECORATORS.has(decoratorName(callee) ?? "")
            ) {
              checkOptions(options);
            }
          }
        }
      },
    };
  },
});
