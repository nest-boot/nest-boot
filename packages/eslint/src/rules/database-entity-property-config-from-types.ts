import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import type { RuleFix, RuleFixer } from "@typescript-eslint/utils/ts-eslint";

import { createRule } from "../utils/createRule.js";
import { isAlignedColumnType } from "../utils/entity-property/column-type-validators.js";
import { computeTypeInfo } from "../utils/entity-property/compute-type-info.js";
import {
  addEnumImport,
  addPropertyDecorator,
  addPropertyDecoratorImports,
  buildEnumDecorator,
  collectRuntimeReferences,
  hasSpreadArgumentOrOption,
  isEntityClass,
  isInheritedDecoratedColumn,
  parseEnumDecorator,
  parsePropertyDecorator,
  resolveAlignedDecoratorText,
} from "../utils/entity-property/decorator-helpers.js";
import {
  buildUseEmbeddedDecoratorFixes,
  evaluateEmbeddedDecorator,
  extractEmbeddedTypeInfo,
} from "../utils/entity-property/embedded-helpers.js";
import { isEncryptedPropertyStringCompatible } from "../utils/entity-property/json-and-ts-inference.js";
import { inspectMemberDecorators } from "../utils/entity-property/member-helpers.js";
import { evaluateToOneRelationDecorator } from "../utils/entity-property/relation-helpers.js";
import {
  type CallDecorator,
  CORE_MODULE,
  createEntityPropertyContext,
  DECORATORS_MODULE,
  evaluateManagedPropertyOptions,
  isNonPersistedUndecoratedMember,
  isStaticOrPrivateIdentifierMember,
  type TypeInfo,
} from "../utils/entity-property/shared.js";
import { promoteTypeImportFixes } from "../utils/import-fixes.js";
import { isTypeOnlyImportReference } from "../utils/imports.js";

export default createRule<
  [],
  | "alignPropertyDecoratorWithTsType"
  | "alignEmbeddedDecoratorWithTsType"
  | "alignRelationDecoratorWithTsType"
  | "alignEncryptedPropertyOptions"
  | "alignSearchablePropertyOptions"
  | "encryptedPropertyRequiresStringType"
  | "useEmbeddedDecorator"
  | "useEnumDecorator"
>({
  name: "database-entity-property-config-from-types",
  meta: {
    type: "problem",
    docs: {
      description:
        "enforce MikroORM entity and embeddable property decorator configuration from TypeScript types",
      recommended: true,
      requiresTypeChecking: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      alignPropertyDecoratorWithTsType:
        "@Property decorator should align with the TypeScript type (type and nullable).",
      alignEmbeddedDecoratorWithTsType:
        "@Embedded decorator should align with the TypeScript type (entity, array, and nullable).",
      alignRelationDecoratorWithTsType:
        "Relation decorator should align nullable with the TypeScript type.",
      alignEncryptedPropertyOptions:
        "@EncryptedProperty should infer its entity type from the class, align nullable and omit type, columnType, columnTypes and length.",
      alignSearchablePropertyOptions:
        "@SearchableProperty should infer its entity type from the class, align nullable and omit type, index, onCreate and onUpdate.",
      encryptedPropertyRequiresStringType:
        "@EncryptedProperty and EncryptedType require a string-compatible property type.",
      useEmbeddedDecorator:
        "@Embeddable types should use @Embedded decorator instead of @Property decorator.",
      useEnumDecorator:
        "Enum types should use @Enum decorator instead of @Property decorator.",
    },
  },
  create(context) {
    const baseCtx = createEntityPropertyContext(context);
    const { source } = baseCtx;

    const alignManagedPropertyDecorator = (
      decorator: CallDecorator,
      kind: "encrypted" | "searchable",
      typeInfo: TypeInfo | null,
    ): void => {
      const plan = evaluateManagedPropertyOptions(
        source,
        decorator,
        kind,
        typeInfo,
      );
      if (!plan) {
        return;
      }
      const messageId =
        kind === "encrypted"
          ? "alignEncryptedPropertyOptions"
          : "alignSearchablePropertyOptions";
      const call = decorator.expression;
      const typeArguments = call.typeArguments;
      const argument = call.arguments.at(0);
      context.report({
        node: decorator,
        messageId,
        fix: (fixer) => {
          if (plan.replacementCallText) {
            return fixer.replaceText(call, plan.replacementCallText);
          }
          const fixes: RuleFix[] = [];
          if (plan.hasTypeArguments && typeArguments) {
            fixes.push(fixer.remove(typeArguments));
          }
          if (plan.alignOptions && plan.replacementObjectText && argument) {
            fixes.push(fixer.replaceText(argument, plan.replacementObjectText));
          }
          return fixes;
        },
      });
    };

    return {
      ClassDeclaration(node) {
        if (!isEntityClass(baseCtx, node)) {
          return;
        }
        const ctx = baseCtx.forClass(node);
        const hasEnumImport = () => ctx.hasImport(DECORATORS_MODULE, "Enum");

        const typeOnlyRefs = collectRuntimeReferences(ctx, node).filter((ref) =>
          isTypeOnlyImportReference(source, ref),
        );
        if (typeOnlyRefs.length > 0) {
          context.report({
            node,
            messageId: "alignPropertyDecoratorWithTsType",
            fix: (fixer) => promoteTypeImportFixes(fixer, source, typeOnlyRefs),
          });
          return;
        }

        for (const member of node.body.body) {
          if (
            member.type !== AST_NODE_TYPES.PropertyDefinition ||
            isStaticOrPrivateIdentifierMember(member)
          ) {
            continue;
          }

          const {
            hasToManyRelationDecorator,
            hasPassThroughScalarDecorator,
            hasMappingDecorator,
            toOneDecorator,
            toOneDecoratorName,
            embeddedDecorator,
            hasEncryptedType,
            searchableDecorator,
            encryptedDecorator,
            enumDecorator,
            propertyDecorator,
            currentDecoratorName,
          } = inspectMemberDecorators(ctx, member);

          if (hasToManyRelationDecorator || hasPassThroughScalarDecorator) {
            continue;
          }

          if (!hasMappingDecorator && isNonPersistedUndecoratedMember(member)) {
            continue;
          }

          if (toOneDecorator && toOneDecoratorName) {
            const relationPlan = evaluateToOneRelationDecorator(
              ctx,
              member,
              toOneDecorator,
              toOneDecoratorName,
            );
            if (relationPlan) {
              context.report({
                node: toOneDecorator,
                messageId: "alignRelationDecoratorWithTsType",
                fix: relationPlan.fix,
              });
            }
            continue;
          }

          const embeddedInfo = extractEmbeddedTypeInfo(ctx, member);

          if (embeddedDecorator) {
            const embeddedPlan = evaluateEmbeddedDecorator(
              ctx,
              embeddedDecorator,
              embeddedInfo,
            );
            if (embeddedPlan) {
              context.report({
                node: embeddedDecorator,
                messageId: "alignEmbeddedDecoratorWithTsType",
                fix: embeddedPlan.fix,
              });
            }
            continue;
          }

          const typeInfo = computeTypeInfo(ctx, member);

          if (searchableDecorator) {
            alignManagedPropertyDecorator(
              searchableDecorator,
              "searchable",
              typeInfo,
            );
            continue;
          }

          if (encryptedDecorator) {
            const isStringCompatible = isEncryptedPropertyStringCompatible(
              ctx,
              member,
            );
            if (!isStringCompatible) {
              context.report({
                node: member,
                messageId: "encryptedPropertyRequiresStringType",
              });
            }
            alignManagedPropertyDecorator(
              encryptedDecorator,
              "encrypted",
              isStringCompatible ? typeInfo : null,
            );
            continue;
          }

          if (
            hasEncryptedType &&
            !isEncryptedPropertyStringCompatible(ctx, member)
          ) {
            context.report({
              node: member,
              messageId: "encryptedPropertyRequiresStringType",
            });
            continue;
          }

          if (
            !enumDecorator &&
            embeddedInfo?.allTargetsAreEmbeddable &&
            (embeddedInfo.targets.length === 1 ||
              embeddedInfo.canSynthesizeTargetThunk) &&
            currentDecoratorName !== "PrimaryKey"
          ) {
            if (propertyDecorator) {
              const propCall = propertyDecorator.expression;
              const canCarryOptions =
                currentDecoratorName === "Property" &&
                embeddedInfo.canSynthesizeTargetThunk &&
                propCall.arguments.length <= 1 &&
                (propCall.arguments.length === 0 ||
                  (propCall.arguments[0].type ===
                    AST_NODE_TYPES.ObjectExpression &&
                    !propCall.arguments[0].properties.some(
                      (option) => option.type === AST_NODE_TYPES.SpreadElement,
                    )));
              context.report({
                node: propertyDecorator,
                messageId: "useEmbeddedDecorator",
                fix: canCarryOptions
                  ? (fixer) =>
                      buildUseEmbeddedDecoratorFixes(
                        ctx,
                        fixer,
                        member,
                        embeddedInfo,
                        propertyDecorator,
                        true,
                      )
                  : undefined,
              });
              continue;
            } else {
              if (isInheritedDecoratedColumn(ctx, node, member)) {
                continue;
              }
              context.report({
                node: member,
                messageId: "useEmbeddedDecorator",
                fix: embeddedInfo.canSynthesizeTargetThunk
                  ? (fixer) =>
                      buildUseEmbeddedDecoratorFixes(
                        ctx,
                        fixer,
                        member,
                        embeddedInfo,
                      )
                  : undefined,
              });
              continue;
            }
          }

          if (!typeInfo) {
            continue;
          }

          if (enumDecorator) {
            const enumCall = enumDecorator.expression;
            if (hasSpreadArgumentOrOption(enumCall)) {
              if (isTypeOnlyImportReference(source, enumCall.callee)) {
                context.report({
                  node: enumDecorator,
                  messageId: "alignPropertyDecoratorWithTsType",
                  fix: (fixer) =>
                    promoteTypeImportFixes(fixer, source, [enumCall.callee]),
                });
              }
              continue;
            }
            const enumConfig = parseEnumDecorator(ctx, enumDecorator);
            const missingArrayOption =
              typeInfo.isArray &&
              !enumConfig.otherProps.some((prop) => prop.key === "array");

            if (
              enumConfig.nullable !== typeInfo.isNullable ||
              missingArrayOption ||
              isTypeOnlyImportReference(source, enumCall.callee)
            ) {
              const expectedEnumText = buildEnumDecorator(
                ctx,
                typeInfo,
                enumConfig.otherProps,
                enumConfig.items,
              );
              context.report({
                node: enumDecorator,
                messageId: "alignPropertyDecoratorWithTsType",
                fix: (fixer) => [
                  ...addEnumImport(ctx, fixer),
                  fixer.replaceText(enumDecorator, expectedEnumText),
                ],
              });
            }
            continue;
          }

          if (
            typeInfo.isEnum &&
            !(hasEncryptedType && currentDecoratorName === "Property")
          ) {
            const enumRefFixes = (fixer: RuleFixer): RuleFix[] =>
              typeInfo.typeReference &&
              isTypeOnlyImportReference(source, typeInfo.typeReference)
                ? promoteTypeImportFixes(fixer, source, [
                    typeInfo.typeReference,
                  ])
                : [];
            if (propertyDecorator) {
              const propCall = propertyDecorator.expression;
              const canCarryOptions =
                currentDecoratorName === "Property" &&
                propCall.arguments.length <= 1 &&
                (propCall.arguments.length === 0 ||
                  (propCall.arguments[0].type ===
                    AST_NODE_TYPES.ObjectExpression &&
                    !propCall.arguments[0].properties.some(
                      (option) => option.type === AST_NODE_TYPES.SpreadElement,
                    )));
              const carriedProps = canCarryOptions
                ? parsePropertyDecorator(
                    ctx,
                    propertyDecorator,
                  ).otherProps.filter(
                    (prop) =>
                      prop.key !== "runtimeType" && prop.key !== "items",
                  )
                : [];
              context.report({
                node: propertyDecorator,
                messageId: "useEnumDecorator",
                fix: canCarryOptions
                  ? (fixer) => {
                      const newDecoratorText = buildEnumDecorator(
                        ctx,
                        typeInfo,
                        carriedProps,
                      );
                      return [
                        ...(hasEnumImport() ? [] : addEnumImport(ctx, fixer)),
                        ...enumRefFixes(fixer),
                        fixer.replaceText(propertyDecorator, newDecoratorText),
                      ];
                    }
                  : undefined,
              });
              continue;
            }

            context.report({
              node: member,
              messageId: "useEnumDecorator",
              fix: (fixer) => {
                const newDecoratorText = buildEnumDecorator(ctx, typeInfo);
                return [
                  ...(hasEnumImport() ? [] : addEnumImport(ctx, fixer)),
                  ...enumRefFixes(fixer),
                  fixer.insertTextBefore(member, `${newDecoratorText}\n  `),
                ];
              },
            });
            continue;
          }

          if (!propertyDecorator) {
            if (isInheritedDecoratedColumn(ctx, node, member)) {
              continue;
            }
            context.report({
              node: member,
              messageId: "alignPropertyDecoratorWithTsType",
              fix: (fixer) => [
                ...addPropertyDecoratorImports(ctx, fixer, typeInfo),
                addPropertyDecorator(ctx, fixer, member, typeInfo),
              ],
            });
            continue;
          }

          const propertyCall = propertyDecorator.expression;
          if (
            currentDecoratorName === "Property" &&
            hasSpreadArgumentOrOption(propertyCall)
          ) {
            if (propertyCall.typeArguments) {
              const typeArguments = propertyCall.typeArguments;
              context.report({
                node: propertyDecorator,
                messageId: "alignPropertyDecoratorWithTsType",
                fix: (fixer) => fixer.remove(typeArguments),
              });
            }
            continue;
          }

          const currentConfig = parsePropertyDecorator(ctx, propertyDecorator);
          const effectiveTypeInfo = typeInfo.isEnum
            ? { ...typeInfo, propertyType: "t.string" }
            : typeInfo;
          const expectedType =
            currentDecoratorName === "PrimaryKey" &&
            effectiveTypeInfo.propertyType === "t.float"
              ? "t.integer"
              : effectiveTypeInfo.propertyType;

          const typeArguments =
            currentDecoratorName === "Property"
              ? propertyCall.typeArguments
              : undefined;
          let needReport =
            isTypeOnlyImportReference(source, propertyCall.callee) ||
            (currentConfig.typeReference !== undefined &&
              isTypeOnlyImportReference(source, currentConfig.typeReference));

          if (
            !isAlignedColumnType(
              ctx,
              effectiveTypeInfo,
              currentConfig,
              expectedType,
            )
          ) {
            needReport = true;
          }
          if (currentConfig.nullable !== effectiveTypeInfo.isNullable) {
            needReport = true;
          }

          if (!needReport) {
            if (typeArguments) {
              context.report({
                node: propertyDecorator,
                messageId: "alignPropertyDecoratorWithTsType",
                fix: (fixer) => fixer.remove(typeArguments),
              });
            }
            continue;
          }

          context.report({
            node: member,
            messageId: "alignPropertyDecoratorWithTsType",
            fix: (fixer) => {
              const decoratorName = currentDecoratorName ?? "Property";
              const newDecoratorText = resolveAlignedDecoratorText(
                ctx,
                effectiveTypeInfo,
                currentConfig,
                decoratorName,
              );
              const usesTypes = newDecoratorText.includes(
                `${ctx.coreBinding("t")}.`,
              );
              return [
                fixer.replaceText(propertyDecorator, newDecoratorText),
                ...ctx.importFixes(fixer, DECORATORS_MODULE, [decoratorName]),
                ...(usesTypes
                  ? ctx.importFixes(fixer, CORE_MODULE, ["t"])
                  : []),
              ];
            },
          });
        }
      },
    };
  },
});
