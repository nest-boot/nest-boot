import { AST_NODE_TYPES } from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import { promoteTypeImportFixes } from "../utils/import-fixes.js";
import {
  getImportedName,
  isTypeOnlyImportReference,
} from "../utils/imports.js";
import { computeTypeInfo } from "./graphql-field-config-from-types/compute-type-info.js";
import {
  addFieldDecorator,
  evaluateExistingFieldDecorator,
  fixWithTypeInfo,
  hasUnautofixableOptionsArg,
  isGraphqlModelClass,
} from "./graphql-field-config-from-types/field-decorator-fixes.js";
import {
  createGraphqlFieldContext,
  type DecoratorBehavior,
  GRAPHQL_MODULES,
  isTypeOnlySymbol,
  type Options,
} from "./graphql-field-config-from-types/shared.js";

export type { DecoratorBehavior, Options };

export default createRule<
  [Options],
  | "alignFieldDecoratorWithTsType"
  | "missingFieldDecorator"
  | "removeFieldDecorator"
>({
  name: "graphql-field-config-from-types",
  meta: {
    type: "problem",
    docs: {
      description:
        "enforce @Field decorator type and nullable configuration from TypeScript types",
      recommended: true,
      requiresTypeChecking: true,
    },
    fixable: "code",
    schema: [
      {
        type: "object",
        description:
          "Options controlling decorator handling in GraphQL models.",
        properties: {
          decorators: {
            type: "object",
            additionalProperties: {
              type: "string",
              enum: ["ignore", "remove"],
              description:
                "Whether to ignore the property ('ignore') or remove @Field ('remove').",
            },
            description:
              "Configure behavior for each decorator. ignore: skip checks; remove: remove @Field. Default: { HideField: 'remove', OneToOne: 'remove', OneToMany: 'remove', ManyToOne: 'remove', ManyToMany: 'remove' }",
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [
      {
        decorators: {
          HideField: "remove",
          OneToOne: "remove",
          OneToMany: "remove",
          ManyToOne: "remove",
          ManyToMany: "remove",
          TenantManyToOne: "remove",
          UserManyToOne: "remove",
          WorkspaceManyToOne: "remove",
          WorkspaceMemberManyToOne: "remove",
        },
      },
    ],
    messages: {
      alignFieldDecoratorWithTsType:
        "@Field decorator should align with the TypeScript type (type and nullable), or use @HideField() to exclude the property from the GraphQL schema.",
      missingFieldDecorator:
        "Add a @Field decorator aligned with the TypeScript type (type and nullable), or @HideField() to exclude the property from the GraphQL schema.",
      removeFieldDecorator:
        "Property has a @{{decoratorName}} decorator, @Field decorator should be removed.",
    },
  },
  create(context, [options]) {
    const baseCtx = createGraphqlFieldContext(context);
    const { source, filename, ormModules } = baseCtx;

    return {
      ClassDeclaration(node) {
        if (!isGraphqlModelClass(baseCtx, node)) {
          return;
        }
        const ctx = baseCtx.forClass(node);

        const modelImportRefs = node.decorators.flatMap((decorator) =>
          decorator.expression.type === AST_NODE_TYPES.CallExpression &&
          ctx.decoratorName(decorator.expression.callee) !== null &&
          isTypeOnlyImportReference(source, decorator.expression.callee)
            ? [decorator.expression.callee]
            : [],
        );
        if (modelImportRefs.length > 0) {
          context.report({
            node,
            messageId: "alignFieldDecoratorWithTsType",
            fix: (fixer) =>
              promoteTypeImportFixes(fixer, source, modelImportRefs),
          });
          return;
        }

        for (const member of node.body.body) {
          if (
            member.type !== AST_NODE_TYPES.PropertyDefinition ||
            member.static
          ) {
            continue;
          }

          const decoratorConfig = options.decorators ?? {
            HideField: "remove",
            OneToOne: "remove",
            OneToMany: "remove",
            ManyToOne: "remove",
            ManyToMany: "remove",
          };

          let foundDecoratorName: string | null = null;
          let foundBehavior: DecoratorBehavior | null = null;

          for (const decorator of member.decorators) {
            if (decorator.expression.type === AST_NODE_TYPES.CallExpression) {
              const callee = decorator.expression.callee;
              const name =
                getImportedName(
                  source,
                  [...GRAPHQL_MODULES, ...ormModules],
                  callee,
                  filename,
                ) ??
                (callee.type === AST_NODE_TYPES.Identifier
                  ? callee.name
                  : null);
              if (name && name in decoratorConfig) {
                foundDecoratorName = name;
                foundBehavior = decoratorConfig[name];
                break;
              }
            }
          }

          if (foundBehavior === "ignore") {
            continue;
          }

          const fieldDecorator = member.decorators.find(
            (decorator) =>
              decorator.expression.type === AST_NODE_TYPES.CallExpression &&
              ctx.decoratorName(decorator.expression.callee) === "Field",
          );

          if (foundBehavior === "remove" && fieldDecorator) {
            context.report({
              node: fieldDecorator,
              messageId: "removeFieldDecorator",
              data: {
                decoratorName: foundDecoratorName ?? "unknown",
              },
              fix: (fixer) => {
                const decoratorStart = fieldDecorator.range[0];
                const decoratorEnd = fieldDecorator.range[1];
                const textAfter = source.text.slice(
                  decoratorEnd,
                  decoratorEnd + 10,
                );
                const matchNewline = /^(\r?\n\s*)/.exec(textAfter);
                const endPos = matchNewline
                  ? decoratorEnd + matchNewline[0].length
                  : decoratorEnd;

                return fixer.removeRange([decoratorStart, endPos]);
              },
            });
            continue;
          }

          if (foundBehavior === "remove") {
            continue;
          }

          const typeInfo = computeTypeInfo(ctx, member);
          if (!typeInfo?.typeName) {
            continue;
          }

          if (
            typeInfo.isArray &&
            !typeInfo.isCustomType &&
            (typeInfo.typeName === "String" || typeInfo.typeName === "Float") &&
            member.key.type === AST_NODE_TYPES.Identifier &&
            /^ids$|I[Dd]s$|IdsTo[A-Z]/.test(member.key.name)
          ) {
            typeInfo.typeName = "ID";
          }

          if (!fieldDecorator) {
            if (
              member.accessibility === "private" ||
              member.accessibility === "protected" ||
              member.key.type === AST_NODE_TYPES.PrivateIdentifier
            ) {
              continue;
            }
            if (
              typeInfo.isCustomType &&
              (typeInfo.unautofixableCustomType ||
                isTypeOnlySymbol(ctx, typeInfo.typeReference))
            ) {
              context.report({
                node: member,
                messageId: "missingFieldDecorator",
              });
              continue;
            }
            if (
              typeInfo.typeReference &&
              isTypeOnlyImportReference(source, typeInfo.typeReference)
            ) {
              const customRef = typeInfo.typeReference;
              context.report({
                node: member,
                messageId: "missingFieldDecorator",
                fix: (fixer) =>
                  promoteTypeImportFixes(fixer, source, [customRef]),
              });
              continue;
            }
            context.report({
              node: member,
              messageId: "missingFieldDecorator",
              fix: (fixer) => addFieldDecorator(ctx, fixer, member, typeInfo),
            });
            continue;
          }

          const callExpr = fieldDecorator.expression;
          if (callExpr.type !== AST_NODE_TYPES.CallExpression) {
            continue;
          }

          const {
            needReport,
            isSemanticMatch,
            scalarReference,
            hasTypeOnlyScalarOrField,
          } = evaluateExistingFieldDecorator(ctx, callExpr, typeInfo);

          if (
            scalarReference !== null &&
            isTypeOnlyImportReference(source, scalarReference) &&
            (isSemanticMatch || (!needReport && typeInfo.isCustomType))
          ) {
            const ref = scalarReference;
            context.report({
              node: member,
              messageId: "alignFieldDecoratorWithTsType",
              fix: (fixer) => promoteTypeImportFixes(fixer, source, [ref]),
            });
            continue;
          }

          if (!needReport && !hasTypeOnlyScalarOrField) {
            continue;
          }

          if (!typeInfo.scalarExpression) {
            if (
              typeInfo.isCustomType &&
              (typeInfo.unautofixableCustomType ||
                isTypeOnlySymbol(ctx, typeInfo.typeReference))
            ) {
              context.report({
                node: member,
                messageId: "alignFieldDecoratorWithTsType",
              });
              continue;
            }
            if (
              typeInfo.typeReference &&
              isTypeOnlyImportReference(source, typeInfo.typeReference)
            ) {
              const customRef = typeInfo.typeReference;
              context.report({
                node: member,
                messageId: "alignFieldDecoratorWithTsType",
                fix: (fixer) =>
                  promoteTypeImportFixes(fixer, source, [customRef]),
              });
              continue;
            }
          }

          const canFixOptions = !hasUnautofixableOptionsArg(callExpr);
          context.report({
            node: member,
            messageId: "alignFieldDecoratorWithTsType",
            fix: canFixOptions
              ? (fixer) => fixWithTypeInfo(ctx, fixer, fieldDecorator, typeInfo)
              : undefined,
          });
        }
      },
    };
  },
});
