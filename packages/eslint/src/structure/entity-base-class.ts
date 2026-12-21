import { AST_NODE_TYPES, type TSESLint } from "@typescript-eslint/utils";

import {
  type ClassNode,
  extendsDatabaseClass,
  findEntityDecorator,
  findObjectProperty,
  getOptionalParserServices,
  isOwnDatabaseClass,
} from "../utils/database.js";

export const entityBaseClass: TSESLint.RuleModule<"missingBaseEntity"> = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      missingBaseEntity:
        'Extend "BaseEntity" from "@nest-boot/database" in entity classes.',
    },
  },
  create(context) {
    const source = context.sourceCode;
    const services = getOptionalParserServices(source);

    const checkClass = (node: ClassNode): void => {
      if (
        node.abstract ||
        isOwnDatabaseClass(node, context.filename, "BaseEntity")
      ) {
        return;
      }

      const entityDecorator = findEntityDecorator(
        node,
        source,
        context.filename,
      );
      if (!entityDecorator) {
        return;
      }

      const options = entityDecorator.call.arguments.findLast(
        (arg) => arg.type === AST_NODE_TYPES.ObjectExpression,
      );
      // A MikroORM virtual entity has no primary key or persisted base fields.
      if (options && findObjectProperty(options, "expression", source)) {
        return;
      }
      const abstractOption = options
        ? findObjectProperty(options, "abstract", source)
        : undefined;
      if (
        abstractOption?.value.type === AST_NODE_TYPES.Literal &&
        abstractOption.value.value === true
      ) {
        return;
      }

      if (
        !extendsDatabaseClass(
          node.superClass,
          source,
          context.filename,
          services,
          "BaseEntity",
        )
      ) {
        context.report({
          node: node.id ?? node,
          messageId: "missingBaseEntity",
        });
      }
    };

    return {
      ClassDeclaration: checkClass,
      ClassExpression: checkClass,
    };
  },
};
