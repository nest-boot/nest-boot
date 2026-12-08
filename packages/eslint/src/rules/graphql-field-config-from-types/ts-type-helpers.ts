import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope } from "@typescript-eslint/utils/ts-eslint";
import {
  isSymbolFlagSet,
  isTypeFlagSet,
  isTypeReference,
  unionConstituents,
} from "ts-api-utils";
import * as ts from "typescript";

import {
  type GraphqlFieldContext,
  hasClassSymbol,
  isUnusableType,
  type TypeInfo,
} from "./shared.js";

/**
 * Checks whether a TypeScript type includes `null` or `undefined`.
 * @param type - TypeScript type.
 * @returns True when nullish constituents are present.
 */
export function hasNullishFlag(type: ts.Type): boolean {
  return unionConstituents(type).some((member) =>
    isTypeFlagSet(member, ts.TypeFlags.Null | ts.TypeFlags.Undefined),
  );
}

/**
 * Strips `null` and `undefined` from a TypeScript type while preserving unconstrained type parameters.
 * @param typeChecker - TypeScript type checker.
 * @param type - TypeScript type.
 * @returns Non-nullable TypeScript type.
 */
export function stripExplicitNullish(
  typeChecker: ts.TypeChecker,
  type: ts.Type,
): ts.Type {
  if (!type.isUnion()) {
    // Avoid getNonNullableType on non-unions: in TS 4.8+, getNonNullableType(T)
    // narrows an unconstrained type parameter T into `T & {}`.
    return type;
  }
  const hasTypeParam = type.types.some((member) =>
    isTypeFlagSet(member, ts.TypeFlags.TypeParameter),
  );
  if (hasTypeParam) {
    const remaining = type.types.filter(
      (member) =>
        !isTypeFlagSet(member, ts.TypeFlags.Null | ts.TypeFlags.Undefined),
    );
    if (remaining.length === 1) {
      return remaining[0];
    }
    if (remaining.length === type.types.length) {
      return type;
    }
  }
  return typeChecker.getNonNullableType(type);
}

/**
 * Checks whether a resolved TypeScript type node contains `null` or `undefined`.
 * @param ctx - GraphQL field context.
 * @param node - Type AST node.
 * @returns True when resolved type members include `null` or `undefined`.
 */
export function hasResolvedNullishType(
  ctx: GraphqlFieldContext,
  node: TSESTree.TypeNode,
): boolean {
  if (!ctx.checker || !ctx.esTreeNodeToTSNodeMap) {
    return false;
  }
  try {
    const tsNode = ctx.esTreeNodeToTSNodeMap.get(node);
    if (!ts.isTypeNode(tsNode)) {
      return false;
    }
    return hasNullishFlag(ctx.checker.getTypeFromTypeNode(tsNode));
  } catch {
    return false;
  }
}

/**
 * Extracts the element type of a resolved TypeScript array or `ReadonlyArray` type.
 * @param typeChecker - TypeScript type checker.
 * @param type - Array TypeScript type.
 * @returns Element TypeScript type, or null if not an array.
 */
export function extractArrayElementTsType(
  typeChecker: ts.TypeChecker,
  type: ts.Type,
): ts.Type | null {
  if (typeChecker.isArrayType(type) || type.symbol?.name === "ReadonlyArray") {
    return (
      (isTypeReference(type)
        ? typeChecker.getTypeArguments(type)[0]
        : undefined) ??
      typeChecker.getIndexTypeOfType(type, ts.IndexKind.Number) ??
      null
    );
  }
  return null;
}

/**
 * Checks whether all union constituents of `type` carry `ts.TypeFlags.EnumLike`.
 * @param type - TypeScript type.
 * @returns True when all parts are enum-like.
 */
export function isEnumLikeType(type: ts.Type): boolean {
  const parts = unionConstituents(type);
  return (
    parts.length > 0 &&
    parts.every((member) => isTypeFlagSet(member, ts.TypeFlags.EnumLike))
  );
}

/**
 * Checks whether `name` in scope resolves exclusively to a type-only import binding.
 * @param ctx - GraphQL field context.
 * @param name - Identifier name to check.
 * @returns True when bound via `import type`.
 */
function isTypeOnlyImportedName(
  ctx: GraphqlFieldContext,
  name: string,
): boolean {
  return (
    ASTUtils.findVariable(ctx.source.getScope(ctx.importLocation), name)
      ?.defs ?? []
  ).some(
    (def) =>
      def.type === Scope.DefinitionType.ImportBinding &&
      def.parent.type === AST_NODE_TYPES.ImportDeclaration &&
      (def.parent.importKind === "type" ||
        (def.node.type === AST_NODE_TYPES.ImportSpecifier &&
          def.node.importKind === "type")),
  );
}

/**
 * Maps a homogeneous primitive/literal union TypeScript type to its built-in GraphQL scalar.
 * @param type - TypeScript type.
 * @returns GraphQL scalar name (`Boolean`, `String`, `Float`), or null.
 */
export function classifyHomogeneousScalarFromTsType(
  type: ts.Type,
): "Boolean" | "String" | "Float" | null {
  if (isEnumLikeType(type)) {
    return null;
  }
  const parts = unionConstituents(type);
  const isHomogeneous = (flag: ts.TypeFlags) =>
    parts.length > 0 && parts.every((member) => isTypeFlagSet(member, flag));
  if (isHomogeneous(ts.TypeFlags.BooleanLike)) {
    return "Boolean";
  }
  if (isHomogeneous(ts.TypeFlags.StringLike)) {
    return "String";
  }
  if (isHomogeneous(ts.TypeFlags.NumberLike)) {
    return "Float";
  }
  return null;
}

/**
 * Checks whether `type` represents a `Record<*, *>` or plain string-indexed object.
 * @param typeChecker - TypeScript type checker.
 * @param type - TypeScript type.
 * @returns True when compatible with `GraphQLJSONObject`.
 */
export function isRecordObjectTsType(
  typeChecker: ts.TypeChecker,
  type: ts.Type,
): boolean {
  return (
    type.aliasSymbol?.name === "Record" ||
    (isTypeFlagSet(type, ts.TypeFlags.Object) &&
      !hasClassSymbol(type) &&
      typeChecker.getIndexTypeOfType(type, ts.IndexKind.String) !== undefined &&
      typeChecker.getPropertiesOfType(type).length === 0)
  );
}

/**
 * Infers GraphQL item type metadata for an array element TypeScript type.
 * @param ctx - GraphQL field context.
 * @param elemType - Resolved element type.
 * @param location - TypeScript AST location for scope resolution.
 * @param isIdProperty - Whether the owning field name ends in `id`/`Id`/`ID`.
 * @returns Inferred GraphQL type name and custom-type flags.
 */
export function inferGraphqlElementFromTsType(
  ctx: GraphqlFieldContext,
  elemType: ts.Type,
  location: ts.Node,
  isIdProperty: boolean,
): {
  typeName: string;
  isCustomType?: boolean;
  unautofixableCustomType?: boolean;
} {
  if (isIdProperty) {
    return { typeName: "ID" };
  }
  const homogeneousScalar = classifyHomogeneousScalarFromTsType(elemType);
  if (homogeneousScalar) {
    return { typeName: homogeneousScalar };
  }
  if (ctx.checker && isRecordObjectTsType(ctx.checker, elemType)) {
    return { typeName: "GraphQLJSONObject" };
  }
  const rawTargetSym = elemType.aliasSymbol ?? elemType.symbol;
  const targetSym =
    rawTargetSym &&
    ctx.checker &&
    isSymbolFlagSet(rawTargetSym, ts.SymbolFlags.Alias)
      ? ctx.checker.getAliasedSymbol(rawTargetSym)
      : rawTargetSym;
  if (
    targetSym &&
    ctx.checker &&
    isSymbolFlagSet(targetSym, ts.SymbolFlags.Value)
  ) {
    const resolvedInScope = ctx.checker.resolveName(
      targetSym.name,
      location,
      ts.SymbolFlags.Value,
      false,
    );
    const unaliasedInScope =
      resolvedInScope && isSymbolFlagSet(resolvedInScope, ts.SymbolFlags.Alias)
        ? ctx.checker.getAliasedSymbol(resolvedInScope)
        : resolvedInScope;
    if (
      unaliasedInScope === targetSym &&
      !isTypeOnlyImportedName(ctx, targetSym.name)
    ) {
      return { typeName: targetSym.name, isCustomType: true };
    }
  }
  return {
    typeName: targetSym?.name ?? "__unresolvable__",
    isCustomType: true,
    unautofixableCustomType: true,
  };
}

interface AliasedArrayState {
  arrayDepth: number;
  isNullable: boolean;
  isItemsNullable: boolean;
  isIdProperty: boolean;
  semanticTargetNode?: TSESTree.TypeNode;
  fullTypeNode?: TSESTree.TypeNode;
}

/**
 * Unwraps nested array type aliases (such as `Matrix = string[][]`) into `TypeInfo`.
 * @param ctx - GraphQL field context.
 * @param targetTypeNode - Innermost syntactic type node.
 * @param state - Accumulated array and nullability state.
 * @returns Resolved array `TypeInfo`, or null when not an aliased array.
 */
export function resolveAliasedArrayTypeInfo(
  ctx: GraphqlFieldContext,
  targetTypeNode: TSESTree.TypeNode,
  state: AliasedArrayState,
): TypeInfo | null {
  if (
    !ctx.checker ||
    !ctx.esTreeNodeToTSNodeMap ||
    targetTypeNode.type !== AST_NODE_TYPES.TSTypeReference
  ) {
    return null;
  }
  const tsTargetRef = ctx.esTreeNodeToTSNodeMap.get(targetTypeNode);
  if (!ts.isTypeNode(tsTargetRef)) {
    return null;
  }

  let currentTs = stripExplicitNullish(
    ctx.checker,
    ctx.checker.getTypeFromTypeNode(tsTargetRef),
  );
  const seenArrayTypes = new Set<ts.Type>();
  let hasCycle = false;
  let lastRawElem: ts.Type | null = null;
  let extraDepth = 0;
  let isItemsNullable = state.isItemsNullable;

  for (;;) {
    if (seenArrayTypes.has(currentTs)) {
      hasCycle = true;
      break;
    }
    seenArrayTypes.add(currentTs);
    const nextElem = extractArrayElementTsType(ctx.checker, currentTs);
    if (!nextElem) {
      break;
    }
    extraDepth += 1;
    lastRawElem = nextElem;
    if (hasNullishFlag(nextElem)) {
      isItemsNullable = true;
    }
    currentTs = stripExplicitNullish(ctx.checker, nextElem);
  }

  if (hasCycle || extraDepth === 0 || !lastRawElem) {
    return null;
  }

  const inferredElem = inferGraphqlElementFromTsType(
    ctx,
    currentTs,
    tsTargetRef,
    state.isIdProperty,
  );
  return {
    typeName: inferredElem.typeName,
    isArray: true,
    arrayDepth: state.arrayDepth + extraDepth,
    isNullable: state.isNullable,
    isItemsNullable,
    isCustomType: inferredElem.isCustomType,
    unautofixableCustomType: inferredElem.unautofixableCustomType,
    targetTypeNode: state.semanticTargetNode,
    fullTypeNode: state.fullTypeNode,
    resolvedTargetTsType: currentTs,
    resolvedRawItemTsType: lastRawElem,
  };
}

interface AliasedReferenceState {
  isArray: boolean;
  arrayDepth: number;
  isNullable: boolean;
  isItemsNullable: boolean;
  semanticTargetNode?: TSESTree.TypeNode;
  fullTypeNode?: TSESTree.TypeNode;
}

/**
 * Resolves scalar or `Record` type aliases referenced directly by name.
 * @param ctx - GraphQL field context.
 * @param targetTypeNode - Innermost syntactic type node.
 * @param state - Accumulated array and nullability state.
 * @returns Resolved `TypeInfo` or an optional compatible primitive scalar hint.
 */
export function resolveAliasedReferenceTypeInfo(
  ctx: GraphqlFieldContext,
  targetTypeNode: TSESTree.TypeNode,
  state: AliasedReferenceState,
): { typeInfo?: TypeInfo; compatibleScalar?: string } {
  if (
    !ctx.checker ||
    !ctx.esTreeNodeToTSNodeMap ||
    targetTypeNode.type !== AST_NODE_TYPES.TSTypeReference
  ) {
    return {};
  }
  const tsTarget = ctx.esTreeNodeToTSNodeMap.get(targetTypeNode);
  if (!ts.isTypeNode(tsTarget)) {
    return {};
  }
  const nonNullTarget = stripExplicitNullish(
    ctx.checker,
    ctx.checker.getTypeFromTypeNode(tsTarget),
  );
  if (isUnusableType(nonNullTarget) || isEnumLikeType(nonNullTarget)) {
    return {};
  }

  if (state.isArray) {
    const elemScalar =
      classifyHomogeneousScalarFromTsType(nonNullTarget) ??
      (isRecordObjectTsType(ctx.checker, nonNullTarget)
        ? "GraphQLJSONObject"
        : null);
    if (elemScalar) {
      return {
        typeInfo: {
          typeName: elemScalar,
          isArray: true,
          arrayDepth: state.arrayDepth,
          isNullable: state.isNullable,
          isItemsNullable: state.isItemsNullable,
          targetTypeNode: state.semanticTargetNode,
          fullTypeNode: state.fullTypeNode,
        },
      };
    }
    return {};
  }

  const base = {
    isArray: false,
    arrayDepth: 0,
    isNullable: state.isNullable,
    isItemsNullable: state.isItemsNullable,
    targetTypeNode: state.semanticTargetNode,
    fullTypeNode: state.fullTypeNode,
  };
  if (isTypeFlagSet(nonNullTarget, ts.TypeFlags.Boolean)) {
    return { typeInfo: { typeName: "Boolean", ...base } };
  }
  if (isTypeFlagSet(nonNullTarget, ts.TypeFlags.String)) {
    return { typeInfo: { typeName: "String", ...base } };
  }
  if (isTypeFlagSet(nonNullTarget, ts.TypeFlags.Number)) {
    return { typeInfo: { typeName: "Float", ...base } };
  }
  if (isRecordObjectTsType(ctx.checker, nonNullTarget)) {
    return { typeInfo: { typeName: "GraphQLJSONObject", ...base } };
  }

  return {
    compatibleScalar:
      classifyHomogeneousScalarFromTsType(nonNullTarget) ?? undefined,
  };
}
