import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { isSymbolFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import { createRule } from "../utils/createRule.js";
import { computeTypeInfo } from "../utils/entity-property/compute-type-info.js";
import { isEntityClass } from "../utils/entity-property/decorator-helpers.js";
import {
  hasResolvedNullishType,
  isEncryptedPropertyStringCompatible,
} from "../utils/entity-property/json-and-ts-inference.js";
import { inspectMemberDecorators } from "../utils/entity-property/member-helpers.js";
import {
  CORE_MODULE,
  createEntityPropertyContext,
  type EntityPropertyContext,
  isNonPersistedUndecoratedMember,
  isNullishTypeNode,
  isStaticOrPrivateIdentifierMember,
} from "../utils/entity-property/shared.js";

/**
 * Finds unimported `Opt` type references inside an entity class's property annotations.
 * @param ctx - Entity property context.
 * @param node - Entity class declaration node.
 * @returns Identifier nodes referencing an unbound `Opt`.
 */
function findMissingOptIdentifiers(
  ctx: EntityPropertyContext,
  node: TSESTree.ClassDeclaration,
): TSESTree.Identifier[] {
  const annotations = node.body.body
    .filter(ASTUtils.isNodeOfType(AST_NODE_TYPES.PropertyDefinition))
    .filter((member) => !isStaticOrPrivateIdentifierMember(member))
    .flatMap((member) =>
      member.typeAnnotation ? [member.typeAnnotation] : [],
    );
  return (ctx.source.scopeManager?.globalScope?.through ?? []).flatMap(
    (reference) =>
      ASTUtils.isIdentifier(reference.identifier) &&
      reference.identifier.name === "Opt" &&
      reference.identifier.parent.type === AST_NODE_TYPES.TSTypeReference &&
      annotations.some(
        (annotation) =>
          annotation.range[0] <= reference.identifier.range[0] &&
          annotation.range[1] >= reference.identifier.range[1],
      )
        ? [reference.identifier]
        : [],
  );
}

/**
 * Resolves a class identifier type annotation string from a `new ClassName(...)` initializer.
 * @param ctx - Entity property context.
 * @param expr - `NewExpression` initializer node.
 * @returns Emittable TypeScript class type text, or null when not a direct class constructor.
 */
function resolveConstructorTypeName(
  ctx: EntityPropertyContext,
  expr: TSESTree.NewExpression,
): string | null {
  if (!ASTUtils.isIdentifier(expr.callee)) {
    return null;
  }
  const raw = ctx.checker.getSymbolAtLocation(
    ctx.parserServices.esTreeNodeToTSNodeMap.get(expr.callee),
  );
  const sym =
    raw && isSymbolFlagSet(raw, ts.SymbolFlags.Alias)
      ? ctx.checker.getAliasedSymbol(raw)
      : raw;
  if (!sym || !isSymbolFlagSet(sym, ts.SymbolFlags.Class)) {
    return null;
  }
  return `${expr.callee.name}${expr.typeArguments ? ctx.source.getText(expr.typeArguments) : ""}`;
}

/**
 * Formats the inner type text replacing a redundant `Opt<T>` wrapper inside a union.
 * @param source - ESLint source code.
 * @param inner - Inner type argument node of `Opt<T>`.
 * @param memberCount - Total number of union members in the annotation.
 * @returns Replacement type text, parenthesized when required by union precedence.
 */
function formatRedundantOptReplacement(
  source: Readonly<SourceCode>,
  inner: TSESTree.TypeNode,
  memberCount: number,
): string {
  const text = source.getText(inner);
  const needsParens =
    memberCount > 1 &&
    [
      AST_NODE_TYPES.TSFunctionType,
      AST_NODE_TYPES.TSConstructorType,
      AST_NODE_TYPES.TSConditionalType,
    ].some((kind) => kind === inner.type);
  return needsParens ? `(${text})` : text;
}

export default createRule<
  [],
  | "useOptTypeForInitializedProperty"
  | "redundantNullableOpt"
  | "missingOptImport"
>({
  name: "database-entity-property-opt",
  meta: {
    type: "problem",
    docs: {
      description:
        "require Opt<T> for initialized non-nullable entity properties and remove redundant nullable wrappers",
      recommended: true,
      requiresTypeChecking: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      redundantNullableOpt:
        "Nullable entity properties are already optional in em.create(). Remove Opt<T> and preserve the nullable type.",
      useOptTypeForInitializedProperty:
        "Properties with non-null initializers should use the Opt<T> type wrapper.",
      missingOptImport: "Import Opt from @mikro-orm/core.",
    },
  },
  create(context) {
    const base = createEntityPropertyContext(context);
    const { source } = base;
    return {
      ClassDeclaration(node) {
        if (!isEntityClass(base, node)) {
          return;
        }
        const ctx = base.forClass(node);
        const binding = ctx.coreBinding("Opt");
        const missing = findMissingOptIdentifiers(ctx, node);
        if (missing.length) {
          context.report({
            node: missing[0],
            messageId: "missingOptImport",
            fix: (fixer) => [
              ...ctx.importFixes(fixer, CORE_MODULE, ["Opt"], false),
              ...missing.map((identifier) =>
                fixer.replaceText(identifier, binding),
              ),
            ],
          });
        }

        for (const member of node.body.body) {
          if (
            member.type !== AST_NODE_TYPES.PropertyDefinition ||
            isStaticOrPrivateIdentifierMember(member)
          ) {
            continue;
          }
          const annotation = member.typeAnnotation?.typeAnnotation;
          const types =
            annotation?.type === AST_NODE_TYPES.TSUnionType
              ? annotation.types
              : annotation
                ? [annotation]
                : [];
          for (const type of types) {
            if (
              type.type !== AST_NODE_TYPES.TSTypeReference ||
              ctx.coreName(type.typeName) !== "Opt"
            ) {
              continue;
            }
            const inner = type.typeArguments?.params[0];
            if (
              inner &&
              (member.optional ||
                types.some(isNullishTypeNode) ||
                hasResolvedNullishType(ctx, inner))
            ) {
              context.report({
                node: type,
                messageId: "redundantNullableOpt",
                fix: (fixer) =>
                  fixer.replaceText(
                    type,
                    formatRedundantOptReplacement(source, inner, types.length),
                  ),
              });
            }
          }
          const { value } = member;
          if (
            !value ||
            member.optional ||
            (value.type === AST_NODE_TYPES.Literal && value.value === null) ||
            (annotation?.type === AST_NODE_TYPES.TSTypeReference &&
              ctx.coreName(annotation.typeName) === "Opt")
          ) {
            continue;
          }
          const {
            hasRelationDecorator,
            hasPassThroughScalarDecorator,
            hasMappingDecorator,
            embeddedDecorator,
            encryptedDecorator,
            hasEncryptedType,
          } = inspectMemberDecorators(ctx, member);
          if (
            hasRelationDecorator ||
            hasPassThroughScalarDecorator ||
            (!hasMappingDecorator && isNonPersistedUndecoratedMember(member)) ||
            ((encryptedDecorator || hasEncryptedType) &&
              !isEncryptedPropertyStringCompatible(ctx, member))
          ) {
            continue;
          }
          const info = computeTypeInfo(ctx, member);
          const inferredCtorType =
            !info &&
            !annotation &&
            embeddedDecorator &&
            value.type === AST_NODE_TYPES.NewExpression
              ? resolveConstructorTypeName(ctx, value)
              : null;
          if ((!info || info.isNullable) && !inferredCtorType) {
            continue;
          }
          const type = annotation
            ? source.getText(annotation)
            : (inferredCtorType ?? info?.typeName ?? "");
          const text = `${binding}<${type}>`;
          context.report({
            node: member,
            messageId: "useOptTypeForInitializedProperty",
            fix: (fixer) => [
              annotation
                ? fixer.replaceText(annotation, text)
                : fixer.insertTextAfter(member.key, ": " + text),
              ...ctx.importFixes(fixer, CORE_MODULE, ["Opt"], false),
            ],
          });
        }
      },
    };
  },
});
