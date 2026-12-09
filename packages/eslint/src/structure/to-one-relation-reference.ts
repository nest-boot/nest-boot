import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";

import { getImportedName } from "../utils/imports.js";

const decoratorModules = [
  "@mikro-orm/core",
  "@mikro-orm/decorators/legacy",
  "@mikro-orm/decorators/es",
];

export const toOneRelationReference: TSESLint.RuleModule<"options" | "type"> = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      options:
        'Pass "{ ref: true }" to @ManyToOne / @OneToOne decorators and type the property as "Ref<T>".',
      type: 'Type @ManyToOne / @OneToOne entity relations as "Ref<T>" (or "Ref<T> | null") from "@mikro-orm/core".',
    },
  },
  create(context) {
    const source = context.sourceCode;

    /**
     * Checks the reference type through nullable or optional wrappers.
     * @param type - The property's type annotation.
     * @returns Whether the type includes a MikroORM reference.
     */
    function hasRef(type: TSESTree.TypeNode | undefined): boolean {
      if (type?.type === AST_NODE_TYPES.TSTypeReference) {
        const name = getImportedName(source, "@mikro-orm/core", type.typeName);
        return (
          name === "Ref" ||
          (name === "Opt" && type.typeArguments?.params.some(hasRef) === true)
        );
      }
      return (
        (type?.type === AST_NODE_TYPES.TSUnionType ||
          type?.type === AST_NODE_TYPES.TSIntersectionType) &&
        type.types.some(hasRef)
      );
    }

    return {
      PropertyDefinition(node) {
        for (const { expression } of node.decorators) {
          if (expression.type !== AST_NODE_TYPES.CallExpression) {
            continue;
          }
          const name = getImportedName(
            source,
            decoratorModules,
            expression.callee,
          );
          if (name !== "ManyToOne" && name !== "OneToOne") {
            continue;
          }
          const options = expression.arguments.findLast(
            ASTUtils.isNodeOfType(AST_NODE_TYPES.ObjectExpression),
          );
          const getOption = (key: string) =>
            options?.properties
              .filter((property) => property.type === AST_NODE_TYPES.Property)
              .findLast(
                (property) =>
                  ASTUtils.getPropertyName(
                    property,
                    source.getScope(property),
                  ) === key,
              );
          const ref = getOption("ref");
          const mapToPk = getOption("mapToPk");
          if (
            ref?.value.type !== AST_NODE_TYPES.Literal ||
            ref.value.value !== true ||
            (mapToPk &&
              (mapToPk.value.type !== AST_NODE_TYPES.Literal ||
                mapToPk.value.value !== false))
          ) {
            context.report({ node: expression, messageId: "options" });
          }
          if (!hasRef(node.typeAnnotation?.typeAnnotation)) {
            context.report({ node, messageId: "type" });
          }
        }
      },
    };
  },
};
