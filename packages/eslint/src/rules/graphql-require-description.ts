import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import { getImportedName } from "../utils/imports.js";
import {
  evaluateDescriptionValue,
  findPropertyWithSpreads,
  findStaticProperty,
  hasOpaqueSpread,
  isFunctionLike,
  isIgnoredTestFile,
  isStringLikeLiteral,
  resolveConstExpression,
  resolveStaticEnumMembers,
} from "./graphql-require-description/ast-helpers.js";

/** Rule options for `nest-boot/graphql-require-description`. */
export interface GraphqlRequireDescriptionOptions {
  checkTestFiles?: boolean;
}

/** Diagnostic message IDs reported by `nest-boot/graphql-require-description`. */
export type GraphqlRequireDescriptionMessageId =
  | "missingDescription"
  | "emptyDescription"
  | "missingScalarDescription"
  | "missingEnumValuesMap"
  | "missingEnumValueDescription";

const graphqlModules = ["@nestjs/graphql", "@nest-boot/graphql"];
const typeDecorators = new Set(["ObjectType", "InterfaceType", "InputType"]);
const operationDecorators = new Set(["Query", "Mutation", "Subscription"]);

/**
 * Checks whether an AST expression resolves to `undefined` or `null`.
 * @param node - Resolved AST node.
 * @returns True when `node` represents `undefined` or `null`.
 */
function isNullishNode(node: TSESTree.Node): boolean {
  return (
    (ASTUtils.isIdentifier(node) && node.name === "undefined") ||
    (node.type === AST_NODE_TYPES.Literal && node.value === null)
  );
}

export default createRule<
  [GraphqlRequireDescriptionOptions],
  GraphqlRequireDescriptionMessageId
>({
  name: "graphql-require-description",
  meta: {
    type: "problem",
    docs: {
      description:
        "require non-empty GraphQL descriptions on types, fields, operations, arguments, enums, unions, and scalars",
      recommended: true,
    },
    defaultOptions: [{}],
    schema: [
      {
        type: "object",
        properties: {
          checkTestFiles: {
            type: "boolean",
            description:
              "Whether to enforce GraphQL descriptions in test and fixture files.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      missingDescription:
        "GraphQL {{target}} requires a non-empty `description` option.",
      emptyDescription: "GraphQL {{target}} `description` cannot be empty.",
      missingScalarDescription:
        "GraphQL `@Scalar` class requires a non-empty `description` property or getter.",
      missingEnumValuesMap:
        "GraphQL `registerEnumType` requires a `valuesMap` option describing enum members.",
      missingEnumValueDescription:
        "GraphQL enum member '{{memberName}}' requires a non-empty `description` in `valuesMap`.",
    },
  },
  create(context, [{ checkTestFiles = false }]) {
    if (!checkTestFiles && isIgnoredTestFile(context.cwd, context.filename)) {
      return {};
    }

    const source = context.sourceCode;

    /**
     * Validates that `optionsArg` carries a non-empty `description` property.
     * @param reportNode - Fallback AST node to report when options are omitted.
     * @param optionsArg - Options argument passed to the decorator or factory.
     * @param target - Human-readable GraphQL construct name for diagnostics.
     * @param allowAbstract - Skip description requirement when `isAbstract: true`.
     */
    function checkOptionsDescription(
      reportNode: TSESTree.Node,
      optionsArg: TSESTree.Node | undefined,
      target: string,
      allowAbstract = false,
    ): void {
      if (!optionsArg) {
        context.report({
          node: reportNode,
          messageId: "missingDescription",
          data: { target },
        });
        return;
      }
      if (optionsArg.type === AST_NODE_TYPES.SpreadElement) {
        return;
      }
      const resolved = resolveConstExpression(source, optionsArg);
      if (isNullishNode(resolved)) {
        context.report({
          node: optionsArg,
          messageId: "missingDescription",
          data: { target },
        });
        return;
      }
      if (resolved.type !== AST_NODE_TYPES.ObjectExpression) {
        return;
      }
      if (allowAbstract) {
        const abstractProp = findPropertyWithSpreads(
          source,
          resolved,
          "isAbstract",
        );
        if (abstractProp) {
          const abstractVal = resolveConstExpression(
            source,
            abstractProp.value,
          );
          if (
            abstractVal.type === AST_NODE_TYPES.Literal &&
            abstractVal.value === true
          ) {
            return;
          }
        }
      }
      const descProp = findPropertyWithSpreads(source, resolved, "description");
      if (!descProp) {
        if (!hasOpaqueSpread(source, resolved)) {
          context.report({
            node: optionsArg,
            messageId: "missingDescription",
            data: { target },
          });
        }
        return;
      }
      const status = evaluateDescriptionValue(source, descProp.value);
      if (status === "missing") {
        context.report({
          node: descProp,
          messageId: "missingDescription",
          data: { target },
        });
      } else if (status === "empty") {
        context.report({
          node: descProp.value,
          messageId: "emptyDescription",
          data: { target },
        });
      }
    }

    /**
     * Checks a `@Scalar(...)` class declaration for a non-empty `description` member.
     * @param decorator - `@Scalar` decorator node.
     */
    function checkScalarClass(decorator: TSESTree.Decorator): void {
      const parent = decorator.parent;
      if (
        parent.type !== AST_NODE_TYPES.ClassDeclaration &&
        parent.type !== AST_NODE_TYPES.ClassExpression
      ) {
        return;
      }
      for (const member of parent.body.body) {
        if (
          member.type === AST_NODE_TYPES.MethodDefinition &&
          !member.static &&
          member.kind === "get" &&
          ASTUtils.getPropertyName(member, source.getScope(member)) ===
            "description"
        ) {
          return;
        }
        if (
          member.type === AST_NODE_TYPES.PropertyDefinition &&
          !member.static &&
          ASTUtils.getPropertyName(member, source.getScope(member)) ===
            "description"
        ) {
          if (!member.value) {
            context.report({
              node: member,
              messageId: "missingScalarDescription",
            });
            return;
          }
          const status = evaluateDescriptionValue(source, member.value);
          if (status === "missing") {
            context.report({
              node: member,
              messageId: "missingScalarDescription",
            });
          } else if (status === "empty") {
            context.report({
              node: member.value,
              messageId: "emptyDescription",
              data: { target: "@Scalar" },
            });
          }
          return;
        }
      }
      context.report({
        node: decorator.expression,
        messageId: "missingScalarDescription",
      });
    }

    /**
     * Checks `registerEnumType(enumRef, options)` for both `description` and `valuesMap` descriptions.
     * @param call - `registerEnumType` call expression.
     */
    function checkRegisterEnumType(call: TSESTree.CallExpression): void {
      const [enumRef, optionsArg] = call.arguments;
      checkOptionsDescription(call, optionsArg, "registerEnumType");
      if (!optionsArg || optionsArg.type === AST_NODE_TYPES.SpreadElement) {
        return;
      }
      const optionsObj = resolveConstExpression(source, optionsArg);
      if (optionsObj.type !== AST_NODE_TYPES.ObjectExpression) {
        return;
      }
      const staticMembers = resolveStaticEnumMembers(source, enumRef);
      if (staticMembers?.length === 0) {
        return;
      }
      const valuesMapProp = findPropertyWithSpreads(
        source,
        optionsObj,
        "valuesMap",
      );
      if (!valuesMapProp) {
        if (!hasOpaqueSpread(source, optionsObj)) {
          context.report({
            node: optionsArg,
            messageId: "missingEnumValuesMap",
          });
        }
        return;
      }
      const valuesMapVal = resolveConstExpression(source, valuesMapProp.value);
      if (isNullishNode(valuesMapVal)) {
        context.report({
          node: valuesMapProp,
          messageId: "missingEnumValuesMap",
        });
        return;
      }
      if (valuesMapVal.type !== AST_NODE_TYPES.ObjectExpression) {
        return;
      }
      const describedKeys = new Set<string>();
      for (const entry of valuesMapVal.properties) {
        if (entry.type !== AST_NODE_TYPES.Property || entry.kind !== "init") {
          continue;
        }
        const memberName = ASTUtils.getPropertyName(
          entry,
          source.getScope(entry),
        );
        if (memberName) {
          describedKeys.add(memberName);
        }
        const label = memberName ?? "<computed>";
        const entryObj = resolveConstExpression(source, entry.value);
        if (isNullishNode(entryObj)) {
          context.report({
            node: entry,
            messageId: "missingEnumValueDescription",
            data: { memberName: label },
          });
          continue;
        }
        if (entryObj.type !== AST_NODE_TYPES.ObjectExpression) {
          continue;
        }
        const descProp = findPropertyWithSpreads(
          source,
          entryObj,
          "description",
        );
        if (!descProp) {
          if (!hasOpaqueSpread(source, entryObj)) {
            context.report({
              node: entry.value,
              messageId: "missingEnumValueDescription",
              data: { memberName: label },
            });
          }
          continue;
        }
        const status = evaluateDescriptionValue(source, descProp.value);
        if (status === "missing") {
          context.report({
            node: descProp,
            messageId: "missingEnumValueDescription",
            data: { memberName: label },
          });
        } else if (status === "empty") {
          context.report({
            node: descProp.value,
            messageId: "emptyDescription",
            data: { target: `enum member '${label}'` },
          });
        }
      }
      if (
        staticMembers &&
        !valuesMapVal.properties.some(
          (prop) => prop.type === AST_NODE_TYPES.SpreadElement,
        )
      ) {
        for (const memberName of staticMembers) {
          if (!describedKeys.has(memberName)) {
            context.report({
              node: valuesMapProp.value,
              messageId: "missingEnumValueDescription",
              data: { memberName },
            });
          }
        }
      }
    }

    return {
      Decorator(node) {
        if (node.expression.type !== AST_NODE_TYPES.CallExpression) {
          return;
        }
        const call = node.expression;
        const name = getImportedName(
          source,
          graphqlModules,
          call.callee,
          context.filename,
        );
        if (!name) {
          return;
        }
        const args = call.arguments;

        if (typeDecorators.has(name)) {
          const first = args[0];
          const optionsArg =
            args.length === 0
              ? undefined
              : args.length >= 2
                ? args[1]
                : first &&
                    first.type !== AST_NODE_TYPES.SpreadElement &&
                    isStringLikeLiteral(first)
                  ? undefined
                  : first;
          checkOptionsDescription(call, optionsArg, `@${name}`, true);
          return;
        }

        if (name === "Scalar") {
          checkScalarClass(node);
          return;
        }

        if (name === "Field") {
          const first = args[0];
          const optionsArg =
            args.length === 0
              ? undefined
              : args.length >= 2
                ? args[1]
                : first &&
                    first.type !== AST_NODE_TYPES.SpreadElement &&
                    isFunctionLike(first)
                  ? undefined
                  : first;
          checkOptionsDescription(call, optionsArg, "@Field");
          return;
        }

        if (operationDecorators.has(name)) {
          checkOptionsDescription(call, args[1], `@${name}`);
          return;
        }

        if (name === "ResolveField") {
          const first = args[0];
          const second = args[1];
          let optionsArg: TSESTree.CallExpressionArgument | undefined;
          if (args.length === 1) {
            optionsArg =
              first &&
              first.type !== AST_NODE_TYPES.SpreadElement &&
              (isStringLikeLiteral(first) || isFunctionLike(first))
                ? undefined
                : first;
          } else if (args.length === 2) {
            optionsArg =
              second &&
              second.type !== AST_NODE_TYPES.SpreadElement &&
              isFunctionLike(second)
                ? undefined
                : second;
          } else if (args.length >= 3) {
            optionsArg = args[2];
          }
          checkOptionsDescription(call, optionsArg, "@ResolveField");
          return;
        }

        if (name === "Args") {
          const first = args[0];
          if (!first || first.type === AST_NODE_TYPES.SpreadElement) {
            return;
          }
          const resolvedFirst = resolveConstExpression(source, first);
          if (isStringLikeLiteral(resolvedFirst)) {
            const second = args[1];
            const secondObj =
              second && second.type !== AST_NODE_TYPES.SpreadElement
                ? resolveConstExpression(source, second)
                : undefined;
            const isOptionsObject =
              secondObj?.type === AST_NODE_TYPES.ObjectExpression &&
              findStaticProperty(source, secondObj, "transform") === null;
            checkOptionsDescription(
              call,
              isOptionsObject ? second : undefined,
              "@Args",
            );
            return;
          }
          if (resolvedFirst.type === AST_NODE_TYPES.ObjectExpression) {
            const nameProp = findPropertyWithSpreads(
              source,
              resolvedFirst,
              "name",
            );
            if (
              nameProp &&
              !isNullishNode(resolveConstExpression(source, nameProp.value))
            ) {
              checkOptionsDescription(call, first, "@Args");
            }
          }
        }
      },

      CallExpression(node) {
        const name = getImportedName(
          source,
          graphqlModules,
          node.callee,
          context.filename,
        );
        if (name === "registerEnumType") {
          checkRegisterEnumType(node);
        } else if (name === "createUnionType") {
          checkOptionsDescription(node, node.arguments[0], "createUnionType");
        }
      },

      NewExpression(node) {
        const name = getImportedName(
          source,
          "graphql",
          node.callee,
          context.filename,
        );
        if (name === "GraphQLScalarType") {
          checkOptionsDescription(node, node.arguments[0], "GraphQLScalarType");
        }
      },
    };
  },
});
