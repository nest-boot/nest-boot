import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

import { isWrappedWithOpt } from "./compute-type-info.js";
import { wrapWithOpt } from "./decorator-helpers.js";
import { hasResolvedNullishType } from "./json-and-ts-inference.js";
import {
  type CallDecorator,
  type EntityPropertyContext,
  isCallDecorator,
  isNullishTypeNode,
  PROPERTY_LIKE_DECORATORS,
  RELATION_DECORATORS,
  type TypeInfo,
} from "./shared.js";

/** Redundant `Opt<T>` node paired with its unwrapped inner type node and union size. */
export interface RedundantOptTarget {
  type: TSESTree.TSTypeReference;
  inner: TSESTree.TypeNode;
  memberCount: number;
}

/** Categorized decorators found on a single entity property definition. */
export interface InspectedMemberDecorators {
  hasRelationDecorator: boolean;
  searchableDecorator?: CallDecorator;
  encryptedDecorator?: CallDecorator;
  enumDecorator?: CallDecorator;
  propertyDecorator?: CallDecorator;
  currentDecoratorName: string | null;
}

/** Suggested autofix edit for adding missing `Opt<T>` around an initialized property. */
export interface InitializerOptFixPlan {
  target: TSESTree.Node;
  replace: boolean;
  text: string;
}

/**
 * Finds redundant `Opt<T>` references on nullable or optional entity properties.
 * @param ctx - Entity property context.
 * @param member - Class property AST node.
 * @returns Redundant `Opt<T>` targets requiring removal.
 */
export function findRedundantOptTargets(
  ctx: EntityPropertyContext,
  member: TSESTree.PropertyDefinition,
): RedundantOptTarget[] {
  const annotation = member.typeAnnotation?.typeAnnotation;
  if (!annotation) {
    return [];
  }
  const members =
    annotation.type === AST_NODE_TYPES.TSUnionType
      ? annotation.types
      : [annotation];
  const targets: RedundantOptTarget[] = [];
  for (const type of members) {
    if (
      type.type !== AST_NODE_TYPES.TSTypeReference ||
      ctx.coreName(type.typeName) !== "Opt"
    ) {
      continue;
    }
    const inner = type.typeArguments?.params[0];
    if (
      !inner ||
      !(
        member.optional ||
        members.some(isNullishTypeNode) ||
        hasResolvedNullishType(ctx, inner)
      )
    ) {
      continue;
    }
    targets.push({ type, inner, memberCount: members.length });
  }
  return targets;
}

/**
 * Classifies ORM decorators attached to a class property declaration.
 * @param ctx - Entity property context.
 * @param member - Class property AST node.
 * @returns Categorized decorators and active `@Property`/`@PrimaryKey` name.
 */
export function inspectMemberDecorators(
  ctx: EntityPropertyContext,
  member: TSESTree.PropertyDefinition,
): InspectedMemberDecorators {
  let hasRelationDecorator = false;
  let searchableDecorator: CallDecorator | undefined;
  let encryptedDecorator: CallDecorator | undefined;
  let enumDecorator: CallDecorator | undefined;
  let propertyDecorator: CallDecorator | undefined;
  let currentDecoratorName: string | null = null;

  for (const decorator of member.decorators) {
    if (!isCallDecorator(decorator)) {
      continue;
    }
    const name = ctx.decoratorName(decorator.expression.callee);
    if (!name) {
      continue;
    }
    if (RELATION_DECORATORS.has(name)) {
      hasRelationDecorator = true;
      break;
    }
    if (name === "SearchableProperty") {
      searchableDecorator ??= decorator;
    } else if (name === "EncryptedProperty") {
      encryptedDecorator ??= decorator;
    } else if (name === "Enum") {
      enumDecorator ??= decorator;
    } else if (!propertyDecorator && PROPERTY_LIKE_DECORATORS.has(name)) {
      propertyDecorator = decorator;
      currentDecoratorName = name;
    }
  }

  return {
    hasRelationDecorator,
    searchableDecorator,
    encryptedDecorator,
    enumDecorator,
    propertyDecorator,
    currentDecoratorName,
  };
}

/**
 * Computes the autofix edit needed when a non-nullable initialized property lacks `Opt<T>`.
 * @param ctx - Entity property context.
 * @param member - Class property AST node.
 * @param typeInfo - Normalized property type metadata.
 * @returns Edit descriptor, or null when no `Opt<T>` wrapper is needed.
 */
export function resolveInitializerOptFixPlan(
  ctx: EntityPropertyContext,
  member: TSESTree.PropertyDefinition,
  typeInfo: TypeInfo,
): InitializerOptFixPlan | null {
  const hasInitializer = member.value !== null;
  const isOptWrapped = isWrappedWithOpt(ctx, member);
  const isInitializedToNull =
    hasInitializer &&
    member.value?.type === AST_NODE_TYPES.Literal &&
    member.value?.value === null;

  if (
    !hasInitializer ||
    isInitializedToNull ||
    isOptWrapped ||
    typeInfo.isNullable ||
    member.optional
  ) {
    return null;
  }

  const typeAnnotation = member.typeAnnotation?.typeAnnotation;
  if (typeAnnotation) {
    return {
      target: typeAnnotation,
      replace: true,
      text: wrapWithOpt(ctx, ctx.source.getText(typeAnnotation)),
    };
  }
  if (member.value?.type === AST_NODE_TYPES.Literal) {
    const valueType = typeof member.value.value;
    if (
      valueType === "boolean" ||
      valueType === "number" ||
      valueType === "string"
    ) {
      return {
        target: member.key,
        replace: false,
        text: `: ${wrapWithOpt(ctx, valueType)}`,
      };
    }
  }
  return null;
}
