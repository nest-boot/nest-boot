import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import type { RuleFix, RuleFixer } from "@typescript-eslint/utils/ts-eslint";

import { createRule } from "../utils/createRule.js";
import { promoteTypeImportFixes } from "../utils/import-fixes.js";
import { isTypeOnlyImportReference } from "../utils/imports.js";
import {
  isAlignedColumnType,
  resolveColumnTypeSpec,
} from "./database-entity-property-config-from-types/column-type-validators.js";
import { computeTypeInfo } from "./database-entity-property-config-from-types/compute-type-info.js";
import {
  addEnumImport,
  addOptImport,
  addPropertyDecorator,
  addPropertyDecoratorImports,
  buildEnumDecorator,
  collectRuntimeReferences,
  findMissingOptIdentifiers,
  hasSpreadArgumentOrOption,
  isEntityClass,
  isInheritedDecoratedColumn,
  parseEnumDecorator,
  parsePropertyDecorator,
  resolveAlignedDecoratorText,
} from "./database-entity-property-config-from-types/decorator-helpers.js";
import { isEncryptedPropertyStringCompatible } from "./database-entity-property-config-from-types/json-and-ts-inference.js";
import {
  findRedundantOptTargets,
  inspectMemberDecorators,
  resolveInitializerOptFixPlan,
} from "./database-entity-property-config-from-types/member-helpers.js";
import {
  type CallDecorator,
  CORE_MODULE,
  createEntityPropertyContext,
  DECORATORS_MODULE,
  type EntityPropertyContext,
  evaluateManagedPropertyOptions,
  formatRedundantOptReplacement,
  type TypeInfo,
} from "./database-entity-property-config-from-types/shared.js";

export default createRule<
  [],
  | "alignPropertyDecoratorWithTsType"
  | "alignEncryptedPropertyOptions"
  | "alignSearchablePropertyOptions"
  | "encryptedPropertyRequiresStringType"
  | "useEnumDecorator"
  | "useOptTypeForInitializedProperty"
  | "redundantNullableOpt"
>({
  name: "database-entity-property-config-from-types",
  meta: {
    type: "problem",
    docs: {
      description:
        "enforce @Property and @Enum decorator configuration from TypeScript types and require Opt<T> on initialized properties",
      recommended: true,
      requiresTypeChecking: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      alignPropertyDecoratorWithTsType:
        "@Property decorator should align with the TypeScript type (type and nullable).",
      alignEncryptedPropertyOptions:
        "@EncryptedProperty should infer its entity type from the class, align nullable and omit type, columnType, columnTypes and length.",
      alignSearchablePropertyOptions:
        "@SearchableProperty should infer its entity type from the class, align nullable and omit type, index, onCreate and onUpdate.",
      encryptedPropertyRequiresStringType:
        "@EncryptedProperty and EncryptedType require a string-compatible property type.",
      useEnumDecorator:
        "Enum types should use @Enum decorator instead of @Property decorator.",
      redundantNullableOpt:
        "Nullable entity properties are already optional in em.create(). Remove Opt<T> and preserve the nullable type.",
      useOptTypeForInitializedProperty:
        "Properties with non-null initializers should use the Opt<T> type wrapper.",
    },
  },
  create(context) {
    const baseCtx = createEntityPropertyContext(context);
    const { source } = baseCtx;

    const checkInitializerOptWrapper = (
      ctx: EntityPropertyContext,
      member: TSESTree.PropertyDefinition,
      typeInfo: TypeInfo,
    ): void => {
      const fixPlan = resolveInitializerOptFixPlan(ctx, member, typeInfo);
      if (!fixPlan) {
        return;
      }
      const needsImport = !ctx.hasImport(CORE_MODULE, "Opt", false);
      context.report({
        node: member,
        messageId: "useOptTypeForInitializedProperty",
        fix: (fixer) => [
          fixPlan.replace
            ? fixer.replaceText(fixPlan.target, fixPlan.text)
            : fixer.insertTextAfter(fixPlan.target, fixPlan.text),
          ...(needsImport ? addOptImport(ctx, fixer) : []),
        ],
      });
    };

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

        const missingOpt = findMissingOptIdentifiers(ctx, node);
        if (missingOpt.length > 0) {
          context.report({
            node,
            messageId: "useOptTypeForInitializedProperty",
            fix: (fixer) => [
              ...addOptImport(ctx, fixer),
              ...missingOpt.map((identifier) =>
                fixer.replaceText(identifier, ctx.coreBinding("Opt")),
              ),
            ],
          });
        }

        for (const member of node.body.body) {
          if (member.type !== AST_NODE_TYPES.PropertyDefinition) {
            continue;
          }

          for (const target of findRedundantOptTargets(ctx, member)) {
            context.report({
              node: target.type,
              messageId: "redundantNullableOpt",
              fix: (fixer) =>
                fixer.replaceText(
                  target.type,
                  formatRedundantOptReplacement(
                    source,
                    target.inner,
                    target.memberCount,
                  ),
                ),
            });
          }

          const {
            hasRelationDecorator,
            searchableDecorator,
            encryptedDecorator,
            enumDecorator,
            propertyDecorator,
            currentDecoratorName,
          } = inspectMemberDecorators(ctx, member);

          if (hasRelationDecorator) {
            continue;
          }

          const typeInfo = computeTypeInfo(ctx, member);

          if (searchableDecorator) {
            if (typeInfo) {
              checkInitializerOptWrapper(ctx, member, typeInfo);
            }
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
            } else if (typeInfo) {
              checkInitializerOptWrapper(ctx, member, typeInfo);
            }
            alignManagedPropertyDecorator(
              encryptedDecorator,
              "encrypted",
              isStringCompatible ? typeInfo : null,
            );
            continue;
          }

          let hasStringCompatibleEncryptedType = false;
          if (!enumDecorator && propertyDecorator) {
            const parsedCandidate = parsePropertyDecorator(
              ctx,
              propertyDecorator,
            );
            if (
              resolveColumnTypeSpec(
                ctx,
                parsedCandidate.type,
                parsedCandidate.typeNode,
              ).canonical === "EncryptedType"
            ) {
              if (!isEncryptedPropertyStringCompatible(ctx, member)) {
                context.report({
                  node: member,
                  messageId: "encryptedPropertyRequiresStringType",
                });
                continue;
              }
              hasStringCompatibleEncryptedType =
                currentDecoratorName === "Property";
            }
          }

          if (!typeInfo) {
            continue;
          }

          checkInitializerOptWrapper(ctx, member, typeInfo);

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

          if (typeInfo.isEnum && !hasStringCompatibleEncryptedType) {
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
