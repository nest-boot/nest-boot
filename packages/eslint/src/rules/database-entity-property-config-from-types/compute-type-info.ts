import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { isTypeFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import {
  classifyArrayElementTsType,
  hasResolvedNullishType,
  inferPropertyTypeFromResolvedTsType,
  isEnumType,
} from "./json-and-ts-inference.js";
import {
  type EntityPropertyContext,
  getPropertyType,
  isNullishTypeNode,
  type TypeInfo,
} from "./shared.js";

/**
 * Extracts the simple identifier name of a `TSTypeReference`.
 * @param node - Type AST node.
 * @returns Identifier name, or null.
 */
function getIdentifierName(node: TSESTree.TypeNode): string | null {
  return node.type === AST_NODE_TYPES.TSTypeReference &&
    ASTUtils.isIdentifier(node.typeName)
    ? node.typeName.name
    : null;
}

/**
 * Extracts the element type node from array or `ReadonlyArray` annotations.
 * @param node - Type AST node.
 * @returns Element type AST node, or null.
 */
function extractArrayElementType(
  node: TSESTree.TypeNode,
): TSESTree.TypeNode | null {
  if (node.type === AST_NODE_TYPES.TSArrayType) {
    return node.elementType;
  }
  if (
    node.type === AST_NODE_TYPES.TSTypeOperator &&
    node.operator === "readonly" &&
    node.typeAnnotation?.type === AST_NODE_TYPES.TSArrayType
  ) {
    return node.typeAnnotation.elementType;
  }
  if (
    node.type === AST_NODE_TYPES.TSTypeReference &&
    node.typeName.type === AST_NODE_TYPES.Identifier &&
    (node.typeName.name === "Array" || node.typeName.name === "ReadonlyArray")
  ) {
    return node.typeArguments?.params[0] ?? null;
  }
  return null;
}

/**
 * Checks whether a type node references MikroORM's `Collection`.
 * @param ctx - Entity property context.
 * @param node - Type AST node.
 * @returns True when referencing `Collection`.
 */
function isCollectionType(
  ctx: EntityPropertyContext,
  node: TSESTree.TypeNode,
): boolean {
  return (
    node.type === AST_NODE_TYPES.TSTypeReference &&
    ctx.coreName(node.typeName) === "Collection"
  );
}

/**
 * Checks whether a property type annotation is wrapped at the top level with `Opt<T>`.
 * @param ctx - Entity property context.
 * @param property - Class property AST node.
 * @returns True when annotated as `Opt<...>`.
 */
export function isWrappedWithOpt(
  ctx: EntityPropertyContext,
  property: TSESTree.PropertyDefinition,
): boolean {
  const typeAnnotation = property.typeAnnotation;
  if (typeAnnotation?.type !== AST_NODE_TYPES.TSTypeAnnotation) {
    return false;
  }

  const typeNode = typeAnnotation.typeAnnotation;
  return (
    typeNode.type === AST_NODE_TYPES.TSTypeReference &&
    ctx.coreName(typeNode.typeName) === "Opt"
  );
}

/**
 * Computes normalized MikroORM property metadata for a class property declaration.
 * @param ctx - Entity property context.
 * @param property - Class property AST node.
 * @returns Normalized `TypeInfo`, or null when excluded (e.g. `Collection<T>` or unsupported).
 */
export function computeTypeInfo(
  ctx: EntityPropertyContext,
  property: TSESTree.PropertyDefinition,
): TypeInfo | null {
  let isNullable = false;
  let isArray = false;
  let isEnum = false;

  let baseTypeNode: TSESTree.TypeNode | null =
    property.typeAnnotation?.type === AST_NODE_TYPES.TSTypeAnnotation
      ? property.typeAnnotation.typeAnnotation
      : null;

  // Optional property (?) is treated as nullable
  if (property.optional) {
    isNullable = true;
  }

  // Unwrap outer null/undefined and nested Ref<T>/Opt<T> wrappers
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
      (ctx.coreName(baseTypeNode.typeName) === "Ref" ||
        ctx.coreName(baseTypeNode.typeName) === "Opt")
    ) {
      const inner = baseTypeNode.typeArguments?.params[0] ?? null;
      if (!inner || inner === baseTypeNode) {
        break;
      }
      baseTypeNode = inner;
      continue;
    }
    break;
  }

  // Skip Collection<T> types (these should be handled by OneToMany etc. decorators)
  if (baseTypeNode && isCollectionType(ctx, baseTypeNode)) {
    return null;
  }

  // Carry nullability declared inside aliased types (e.g. type Progress = string | number | null)
  if (
    !isNullable &&
    baseTypeNode &&
    hasResolvedNullishType(ctx, baseTypeNode)
  ) {
    isNullable = true;
  }

  // Array type (T[] or Array<T>) - checked after unwrapping Opt/Ref
  const elementTypeNode = baseTypeNode
    ? extractArrayElementType(baseTypeNode)
    : null;
  if (elementTypeNode) {
    isArray = true;
  }

  const targetTypeNode: TSESTree.TypeNode | null =
    elementTypeNode ?? baseTypeNode;

  // Check if target type is an enum
  if (targetTypeNode) {
    isEnum = isEnumType(ctx, targetTypeNode);
  }

  // When no explicit type, try to infer from literal initializer
  if (!targetTypeNode) {
    if (property.value?.type === AST_NODE_TYPES.Literal) {
      const value = property.value.value;
      const typeOf = typeof value;
      if (typeOf === "boolean") {
        return {
          typeName: "boolean",
          isArray,
          isNullable,
          isEnum: false,
          propertyType: isArray ? "t.json" : getPropertyType("boolean"),
          arrayElementTypeName: isArray ? "boolean" : undefined,
        };
      }
      if (typeOf === "number") {
        return {
          typeName: "number",
          isArray,
          isNullable,
          isEnum: false,
          propertyType: isArray ? "t.array" : getPropertyType("number"),
          arrayElementTypeName: isArray ? "number" : undefined,
        };
      }
      if (typeOf === "string") {
        return {
          typeName: "string",
          isArray,
          isNullable,
          isEnum: false,
          propertyType: isArray ? "t.array" : getPropertyType("string"),
          arrayElementTypeName: isArray ? "string" : undefined,
        };
      }
    }
    return null;
  }

  // Record<*, *> → t.json
  if (
    targetTypeNode.type === AST_NODE_TYPES.TSTypeReference &&
    targetTypeNode.typeName.type === AST_NODE_TYPES.Identifier &&
    targetTypeNode.typeName.name === "Record"
  ) {
    return {
      typeName: "Record",
      isArray,
      isNullable,
      isEnum: false,
      propertyType: "t.json",
      arrayElementTypeName: isArray ? "Record" : undefined,
    };
  }

  // Keyword types
  if (targetTypeNode.type === AST_NODE_TYPES.TSStringKeyword) {
    return {
      typeName: "string",
      isArray,
      isNullable,
      isEnum: false,
      propertyType: isArray ? "t.array" : getPropertyType("string"),
      arrayElementTypeName: isArray ? "string" : undefined,
    };
  }
  if (targetTypeNode.type === AST_NODE_TYPES.TSNumberKeyword) {
    return {
      typeName: "number",
      isArray,
      isNullable,
      isEnum: false,
      propertyType: isArray ? "t.array" : getPropertyType("number"),
      arrayElementTypeName: isArray ? "number" : undefined,
    };
  }
  if (targetTypeNode.type === AST_NODE_TYPES.TSBooleanKeyword) {
    return {
      typeName: "boolean",
      isArray,
      isNullable,
      isEnum: false,
      propertyType: isArray ? "t.json" : getPropertyType("boolean"),
      arrayElementTypeName: isArray ? "boolean" : undefined,
    };
  }
  if (targetTypeNode.type === AST_NODE_TYPES.TSBigIntKeyword) {
    // MikroORM's default t.array returns string elements without a custom converter;
    // do not infer bare t.array for bigint[].
    if (isArray) {
      return null;
    }
    return {
      typeName: "bigint",
      isArray,
      isNullable,
      isEnum: false,
      propertyType: getPropertyType("bigint"),
      arrayElementTypeName: undefined,
    };
  }

  // Inline literal types (e.g. "open" | "closed", 0 | 1, true, 1n) when not an array
  if (!isArray && targetTypeNode.type === AST_NODE_TYPES.TSLiteralType) {
    const lit = targetTypeNode.literal;
    const litKind =
      lit.type === AST_NODE_TYPES.TemplateLiteral
        ? "string"
        : lit.type === AST_NODE_TYPES.Literal
          ? typeof lit.value
          : lit.type === AST_NODE_TYPES.UnaryExpression &&
              lit.operator === "-" &&
              lit.argument.type === AST_NODE_TYPES.Literal
            ? typeof lit.argument.value
            : null;
    if (
      litKind === "string" ||
      litKind === "number" ||
      litKind === "boolean" ||
      litKind === "bigint"
    ) {
      return {
        typeName: litKind,
        isArray: false,
        isNullable,
        isEnum: false,
        propertyType: getPropertyType(litKind),
      };
    }
  }

  // Identifier (class/custom type) or complex array element (e.g. readonly Tag[], ("a" | "b")[], (string | null)[])
  const ident = getIdentifierName(targetTypeNode);
  if (isArray) {
    if (ident === "String" || ident === "Number") {
      const elemName = ident.toLowerCase();
      return {
        typeName: ident,
        isArray: true,
        isNullable,
        isEnum: false,
        propertyType: "t.array",
        arrayElementTypeName: elemName,
      };
    }
    if (ident === "Boolean") {
      return {
        typeName: ident,
        isArray: true,
        isNullable,
        isEnum: false,
        propertyType: "t.json",
        arrayElementTypeName: "boolean",
      };
    }
    if (ident === "BigInt") {
      return null;
    }
    if (ident && isEnum) {
      return {
        typeName: ident,
        isArray: true,
        isNullable,
        isEnum: true,
        propertyType: "t.json",
        arrayElementTypeName: ident,
        typeReference:
          targetTypeNode.type === AST_NODE_TYPES.TSTypeReference
            ? targetTypeNode.typeName
            : undefined,
      };
    }
    const tsElemNode =
      ctx.parserServices.esTreeNodeToTSNodeMap.get(targetTypeNode);
    if (ts.isTypeNode(tsElemNode)) {
      const elemType = ctx.checker.getTypeFromTypeNode(tsElemNode);
      if (
        !isTypeFlagSet(
          elemType,
          ts.TypeFlags.Any |
            ts.TypeFlags.Unknown |
            ts.TypeFlags.Never |
            ts.TypeFlags.Void,
        )
      ) {
        const elemInfo = classifyArrayElementTsType(ctx, elemType);
        if (elemInfo.unsupportedUnion) {
          return null;
        }
        return {
          typeName: ident ?? elemInfo.arrayElementTypeName ?? "json",
          isArray: true,
          isNullable,
          isEnum: false,
          propertyType: elemInfo.propertyType,
          arrayElementTypeName: elemInfo.arrayElementTypeName ?? ident,
        };
      }
    }
    if (ident) {
      return {
        typeName: ident,
        isArray: true,
        isNullable,
        isEnum: false,
        propertyType: "t.json",
        arrayElementTypeName: ident,
      };
    }
    return null;
  }

  if (ident) {
    const directPropertyType = getPropertyType(ident);
    const resolvedInfo =
      directPropertyType === null && !isEnum
        ? inferPropertyTypeFromResolvedTsType(ctx, targetTypeNode)
        : { propertyType: directPropertyType };
    if (resolvedInfo.unsupportedUnion) {
      return null;
    }
    return {
      typeName: ident,
      isArray: resolvedInfo.arrayElementTypeName !== undefined,
      isNullable,
      isEnum,
      propertyType: resolvedInfo.propertyType,
      arrayElementTypeName: resolvedInfo.arrayElementTypeName,
      typeReference:
        isEnum && targetTypeNode.type === AST_NODE_TYPES.TSTypeReference
          ? targetTypeNode.typeName
          : undefined,
    };
  }

  // Inline union, object literal, tuple, template literal, or intersection types
  if (
    targetTypeNode.type === AST_NODE_TYPES.TSUnionType ||
    targetTypeNode.type === AST_NODE_TYPES.TSTypeLiteral ||
    targetTypeNode.type === AST_NODE_TYPES.TSTupleType ||
    targetTypeNode.type === AST_NODE_TYPES.TSIntersectionType ||
    targetTypeNode.type === AST_NODE_TYPES.TSTemplateLiteralType
  ) {
    if (isEnum) {
      return null;
    }
    const resolvedInfo = inferPropertyTypeFromResolvedTsType(
      ctx,
      targetTypeNode,
    );
    if (resolvedInfo.unsupportedUnion || !resolvedInfo.propertyType) {
      return null;
    }
    return {
      typeName: resolvedInfo.arrayElementTypeName ?? resolvedInfo.propertyType,
      isArray: resolvedInfo.arrayElementTypeName !== undefined,
      isNullable,
      isEnum: false,
      propertyType: resolvedInfo.propertyType,
      arrayElementTypeName: resolvedInfo.arrayElementTypeName,
    };
  }

  return null;
}
