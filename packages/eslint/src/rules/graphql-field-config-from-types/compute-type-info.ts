import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import { isTypeFlagSet, unionConstituents } from "ts-api-utils";
import * as ts from "typescript";

import {
  extractArrayElementType,
  getIdentifierName,
  type GraphqlFieldContext,
  isNullishTypeNode,
  isUnusableType,
  scalarFromTsKeyword,
  scalarFromTsLiteral,
  type TypeInfo,
} from "./shared.js";
import {
  classifyHomogeneousScalarFromTsType,
  hasResolvedNullishType,
  isRecordObjectTsType,
  resolveAliasedArrayTypeInfo,
  resolveAliasedReferenceTypeInfo,
  stripExplicitNullish,
} from "./ts-type-helpers.js";

/**
 * Computes normalized GraphQL `@Field` type and nullability metadata for a property.
 * @param ctx - GraphQL field context.
 * @param property - Class property AST node.
 * @returns Normalized `TypeInfo`, or null when type inference yields no field mapping.
 */
export function computeTypeInfo(
  ctx: GraphqlFieldContext,
  property: TSESTree.PropertyDefinition,
): TypeInfo | null {
  let isNullable = false;
  let isItemsNullable = false;
  let isArray = false;

  let baseTypeNode: TSESTree.TypeNode | null =
    property.typeAnnotation?.type === AST_NODE_TYPES.TSTypeAnnotation
      ? property.typeAnnotation.typeAnnotation
      : null;

  if (property.optional) {
    isNullable = true;
  }

  // Unwrap outer null/undefined and nested Ref<T>/Opt<T> wrappers without
  // discarding non-nullish members of multi-branch unions.
  let semanticOuterNode: TSESTree.TypeNode | null = baseTypeNode;
  while (baseTypeNode) {
    if (baseTypeNode.type === AST_NODE_TYPES.TSUnionType) {
      if (baseTypeNode.types.some(isNullishTypeNode)) {
        isNullable = true;
      }
      const nonNullish = baseTypeNode.types.filter(
        (member) => !isNullishTypeNode(member),
      );
      if (nonNullish.length === 0) {
        baseTypeNode = null;
        break;
      }
      if (nonNullish.length === 1) {
        baseTypeNode = nonNullish[0];
        continue;
      }
      break;
    }
    if (
      baseTypeNode.type === AST_NODE_TYPES.TSTypeReference &&
      (ctx.ormTypeName(baseTypeNode.typeName) === "Ref" ||
        ctx.ormTypeName(baseTypeNode.typeName) === "Opt")
    ) {
      const inner = baseTypeNode.typeArguments?.params[0] ?? null;
      if (!inner || inner === baseTypeNode) {
        break;
      }
      baseTypeNode = inner;
      semanticOuterNode = inner;
      continue;
    }
    break;
  }

  // Carry nullability declared inside aliased or union-member types (e.g. "a" | MaybeText)
  if (
    !isNullable &&
    ((semanticOuterNode && hasResolvedNullishType(ctx, semanticOuterNode)) ||
      (baseTypeNode && hasResolvedNullishType(ctx, baseTypeNode)))
  ) {
    isNullable = true;
  }

  // Array type (T[], readonly T[], Array<T>, ReadonlyArray<T>, including nested lists T[][])
  let arrayDepth = 0;
  let rawElementTypeNode: TSESTree.TypeNode | null = null;
  let elementTypeNode: TSESTree.TypeNode | null = baseTypeNode;
  while (elementTypeNode) {
    const nextElem = extractArrayElementType(elementTypeNode);
    if (!nextElem) {
      break;
    }
    isArray = true;
    arrayDepth += 1;
    rawElementTypeNode = nextElem;
    let unwrappedElem: TSESTree.TypeNode | null = nextElem;
    if (unwrappedElem.type === AST_NODE_TYPES.TSUnionType) {
      if (unwrappedElem.types.some(isNullishTypeNode)) {
        isItemsNullable = true;
      }
      const nonNullishElem = unwrappedElem.types.filter(
        (member) => !isNullishTypeNode(member),
      );
      if (nonNullishElem.length === 0) {
        unwrappedElem = null;
      } else if (nonNullishElem.length === 1) {
        unwrappedElem = nonNullishElem[0];
      }
    }
    if (!isItemsNullable && hasResolvedNullishType(ctx, nextElem)) {
      isItemsNullable = true;
    }
    elementTypeNode = unwrappedElem;
  }

  const targetTypeNode: TSESTree.TypeNode | null = isArray
    ? elementTypeNode
    : baseTypeNode;
  const semanticTargetNode: TSESTree.TypeNode | undefined =
    rawElementTypeNode ?? semanticOuterNode ?? undefined;

  if (!targetTypeNode) {
    if (property.value?.type === AST_NODE_TYPES.Literal) {
      const typeOf = typeof property.value.value;
      if (typeOf === "boolean") {
        return { typeName: "Boolean", isArray, arrayDepth, isNullable };
      }
      if (typeOf === "number") {
        return { typeName: "Float", isArray, arrayDepth, isNullable };
      }
      if (typeOf === "string") {
        return { typeName: "String", isArray, arrayDepth, isNullable };
      }
    }
    return null;
  }

  const propertyName =
    property.key.type === AST_NODE_TYPES.Identifier ? property.key.name : null;
  const isIdProperty =
    propertyName === "id" ||
    (typeof propertyName === "string" &&
      (propertyName.endsWith("Id") || propertyName.endsWith("ID")));
  const fullTypeNode = semanticOuterNode ?? baseTypeNode ?? undefined;

  const aliasedArray = resolveAliasedArrayTypeInfo(ctx, targetTypeNode, {
    arrayDepth,
    isNullable,
    isItemsNullable,
    isIdProperty,
    semanticTargetNode,
    fullTypeNode,
  });
  if (aliasedArray) {
    return aliasedArray;
  }

  if (isIdProperty) {
    let canUseIdScalar =
      targetTypeNode.type !== AST_NODE_TYPES.TSUnionType &&
      targetTypeNode.type !== AST_NODE_TYPES.TSTypeLiteral &&
      targetTypeNode.type !== AST_NODE_TYPES.TSTupleType;
    if (!canUseIdScalar && ctx.checker && ctx.esTreeNodeToTSNodeMap) {
      const tsIdTarget = ctx.esTreeNodeToTSNodeMap.get(targetTypeNode);
      if (ts.isTypeNode(tsIdTarget)) {
        const idTargetType = stripExplicitNullish(
          ctx.checker,
          ctx.checker.getTypeFromTypeNode(tsIdTarget),
        );
        canUseIdScalar =
          !isUnusableType(idTargetType) &&
          unionConstituents(idTargetType).every((part) =>
            isTypeFlagSet(
              part,
              ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike,
            ),
          );
      }
    }
    if (canUseIdScalar) {
      return {
        typeName: "ID",
        isArray,
        arrayDepth,
        isNullable,
        isItemsNullable,
        targetTypeNode: semanticTargetNode,
        fullTypeNode,
      };
    }
  }

  if (
    targetTypeNode.type === AST_NODE_TYPES.TSTypeReference &&
    targetTypeNode.typeName.type === AST_NODE_TYPES.Identifier &&
    targetTypeNode.typeName.name === "Record"
  ) {
    return {
      typeName: "GraphQLJSONObject",
      isArray,
      arrayDepth,
      isNullable,
      isItemsNullable,
      targetTypeNode: semanticTargetNode,
      fullTypeNode,
    };
  }

  const scalar =
    scalarFromTsKeyword(targetTypeNode.type) ??
    scalarFromTsLiteral(targetTypeNode);
  if (scalar) {
    return {
      typeName: scalar,
      isArray,
      arrayDepth,
      isNullable,
      isItemsNullable,
      targetTypeNode: semanticTargetNode,
      fullTypeNode,
    };
  }

  if (targetTypeNode.type === AST_NODE_TYPES.TSUnionType) {
    if (ctx.checker && ctx.esTreeNodeToTSNodeMap) {
      const tsTarget = ctx.esTreeNodeToTSNodeMap.get(targetTypeNode);
      if (ts.isTypeNode(tsTarget)) {
        const nonNullTarget = stripExplicitNullish(
          ctx.checker,
          ctx.checker.getTypeFromTypeNode(tsTarget),
        );
        if (isUnusableType(nonNullTarget)) {
          return null;
        }
        const homogeneousScalar =
          classifyHomogeneousScalarFromTsType(nonNullTarget);
        if (homogeneousScalar) {
          return {
            typeName: homogeneousScalar,
            isArray,
            arrayDepth,
            isNullable,
            isItemsNullable,
            compatibleScalar: homogeneousScalar,
            targetTypeNode: semanticTargetNode,
            fullTypeNode,
            resolvedTargetTsType: nonNullTarget,
          };
        }
        return {
          typeName: "__inline_union__",
          isArray,
          arrayDepth,
          isNullable,
          isItemsNullable,
          isCustomType: true,
          unautofixableCustomType: true,
          targetTypeNode: semanticTargetNode,
          fullTypeNode,
          resolvedTargetTsType: nonNullTarget,
        };
      }
    }
    const nonNullishMembers = targetTypeNode.types.filter(
      (member) => !isNullishTypeNode(member),
    );
    const memberScalars = nonNullishMembers.map(
      (member) =>
        scalarFromTsKeyword(member.type) ?? scalarFromTsLiteral(member),
    );
    if (
      memberScalars.length > 0 &&
      memberScalars[0] !== null &&
      memberScalars.every((item) => item === memberScalars[0])
    ) {
      return {
        typeName: memberScalars[0],
        isArray,
        arrayDepth,
        isNullable,
        isItemsNullable,
        targetTypeNode: semanticTargetNode,
        fullTypeNode,
      };
    }
    return {
      typeName: "__inline_union__",
      isArray,
      arrayDepth,
      isNullable,
      isItemsNullable,
      isCustomType: true,
      unautofixableCustomType: true,
      targetTypeNode: semanticTargetNode,
      fullTypeNode,
    };
  }

  const aliasedReference = resolveAliasedReferenceTypeInfo(
    ctx,
    targetTypeNode,
    {
      isArray,
      arrayDepth,
      isNullable,
      isItemsNullable,
      semanticTargetNode,
      fullTypeNode,
    },
  );
  if (aliasedReference.typeInfo) {
    return aliasedReference.typeInfo;
  }

  const ident = getIdentifierName(targetTypeNode);
  if (ident) {
    return {
      typeName: ident,
      isArray,
      arrayDepth,
      isNullable,
      isItemsNullable,
      isCustomType: true,
      compatibleScalar: aliasedReference.compatibleScalar,
      targetTypeNode: semanticTargetNode,
      fullTypeNode,
      typeReference:
        targetTypeNode.type === AST_NODE_TYPES.TSTypeReference
          ? targetTypeNode.typeName
          : undefined,
    };
  }

  if (
    targetTypeNode.type === AST_NODE_TYPES.TSTypeLiteral ||
    targetTypeNode.type === AST_NODE_TYPES.TSTupleType ||
    targetTypeNode.type === AST_NODE_TYPES.TSIntersectionType
  ) {
    if (ctx.checker && ctx.esTreeNodeToTSNodeMap) {
      const tsTarget = ctx.esTreeNodeToTSNodeMap.get(targetTypeNode);
      if (ts.isTypeNode(tsTarget)) {
        const nonNullTarget = stripExplicitNullish(
          ctx.checker,
          ctx.checker.getTypeFromTypeNode(tsTarget),
        );
        if (isRecordObjectTsType(ctx.checker, nonNullTarget)) {
          return {
            typeName: "GraphQLJSONObject",
            isArray,
            arrayDepth,
            isNullable,
            isItemsNullable,
            targetTypeNode: semanticTargetNode,
            fullTypeNode,
          };
        }
      }
    }
    return {
      typeName: "__inline_structural__",
      isArray,
      arrayDepth,
      isNullable,
      isItemsNullable,
      isCustomType: true,
      unautofixableCustomType: true,
      targetTypeNode: semanticTargetNode,
      fullTypeNode,
    };
  }

  return null;
}
