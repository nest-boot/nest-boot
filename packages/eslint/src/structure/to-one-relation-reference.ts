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
    fixable: "code",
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
          const usesRef = hasRef(node.typeAnnotation?.typeAnnotation);
          const mapsToKey =
            mapToPk &&
            (mapToPk.value.type !== AST_NODE_TYPES.Literal ||
              mapToPk.value.value !== false);
          if (
            mapsToKey ||
            ref?.value.type !== AST_NODE_TYPES.Literal ||
            ref.value.value !== true
          ) {
            context.report({
              node: expression,
              messageId: "options",
              fix(fixer) {
                if (
                  !usesRef ||
                  mapsToKey ||
                  options?.properties.some(
                    (property) =>
                      property.type === AST_NODE_TYPES.SpreadElement ||
                      property.computed,
                  )
                ) {
                  return null;
                }
                if (ref) {
                  return ref.value.type === AST_NODE_TYPES.Literal &&
                    ref.value.value === false
                    ? fixer.replaceText(ref.value, "true")
                    : null;
                }
                if (options) {
                  const [first] = options.properties;
                  if (first) {
                    return fixer.insertTextBefore(first, "ref: true, ");
                  }
                  const open = source.getFirstToken(options);
                  return open && fixer.insertTextAfter(open, " ref: true ");
                }
                // An identifier could already contain an options object.
                const args = expression.arguments;
                const positional = args.every(
                  (arg, index) =>
                    arg.type === AST_NODE_TYPES.ArrowFunctionExpression ||
                    arg.type === AST_NODE_TYPES.FunctionExpression ||
                    (name === "OneToOne" &&
                      index === 1 &&
                      arg.type === AST_NODE_TYPES.Literal &&
                      typeof arg.value === "string"),
                );
                const last = source.getLastToken(expression, { skip: 1 });
                if (!positional || !last) {
                  return null;
                }
                if (last.value === ",") {
                  return fixer.insertTextBefore(last, ", { ref: true }");
                }
                return fixer.insertTextAfter(
                  last,
                  args.length ? ", { ref: true }" : "{ ref: true }",
                );
              },
            });
          }
          if (!usesRef) {
            context.report({ node, messageId: "type" });
          }
        }
      },
    };
  },
};
