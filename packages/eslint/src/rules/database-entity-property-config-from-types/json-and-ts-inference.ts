import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import {
  intersectionConstituents,
  isIntersectionType,
  isSymbolFlagSet,
  isTypeFlagSet,
  isTypeReference,
  unionConstituents,
} from "ts-api-utils";
import * as ts from "typescript";

import { type EntityPropertyContext, getPropertyType } from "./shared.js";

const NON_JSON_BUILTINS = new Set([
  "Date",
  "RegExp",
  "Map",
  "Set",
  "WeakMap",
  "WeakSet",
  "Promise",
  "Uint8Array",
  "Buffer",
  "Function",
]);

/**
 * Checks whether an AST type node refers to a runtime TypeScript enum (excluding `const enum`).
 * @param ctx - Entity property context.
 * @param node - Type AST node to inspect.
 * @returns True when backed by a runtime enum symbol.
 */
export function isEnumType(
  ctx: EntityPropertyContext,
  node: TSESTree.Node,
): boolean {
  try {
    const tsNode = ctx.parserServices.esTreeNodeToTSNodeMap.get(node);
    const rawSym =
      ts.isTypeReferenceNode(tsNode) && ts.isIdentifier(tsNode.typeName)
        ? ctx.checker.getSymbolAtLocation(tsNode.typeName)
        : ctx.checker.getSymbolAtLocation(tsNode);
    const sym =
      rawSym && isSymbolFlagSet(rawSym, ts.SymbolFlags.Alias)
        ? ctx.checker.getAliasedSymbol(rawSym)
        : rawSym;
    if (
      sym &&
      (!isSymbolFlagSet(sym, ts.SymbolFlags.Value) ||
        isSymbolFlagSet(sym, ts.SymbolFlags.ConstEnum))
    ) {
      return false;
    }
    const type = ctx.checker.getTypeAtLocation(tsNode);
    return unionConstituents(type).some((part) => {
      const partSym = part.symbol;
      if (!partSym || isSymbolFlagSet(partSym, ts.SymbolFlags.ConstEnum)) {
        return false;
      }
      const isConstEnumMember = partSym.declarations?.some((decl) => {
        if (!ts.isEnumMember(decl)) {
          return false;
        }
        const enumSym = ctx.checker.getSymbolAtLocation(decl.parent.name);
        return Boolean(
          enumSym && isSymbolFlagSet(enumSym, ts.SymbolFlags.ConstEnum),
        );
      });
      if (isConstEnumMember) {
        return false;
      }
      return isSymbolFlagSet(
        partSym,
        ts.SymbolFlags.Enum | ts.SymbolFlags.EnumMember,
      );
    });
  } catch {
    return false;
  }
}

/**
 * Recursively checks whether a TypeScript type can be serialized directly as JSON.
 * @param ctx - Entity property context.
 * @param member - TypeScript type to inspect.
 * @param visited - Cycle-guard set.
 * @param allowUndefined - Whether `undefined` is allowed (e.g. optional properties).
 * @param allowDynamic - Whether `any`/`unknown` inside nested JSON fields is allowed.
 * @returns True when JSON-serializable.
 */
export function isJsonSerializableType(
  ctx: EntityPropertyContext,
  member: ts.Type,
  visited = new Set<ts.Type>(),
  allowUndefined = false,
  allowDynamic = false,
): boolean {
  if (visited.has(member)) {
    return true;
  }
  if (member.isUnion()) {
    return (
      member.types.length > 0 &&
      member.types.every((item) =>
        isJsonSerializableType(
          ctx,
          item,
          visited,
          allowUndefined,
          allowDynamic,
        ),
      )
    );
  }
  if (isIntersectionType(member)) {
    if (
      ctx.checker.getSignaturesOfType(member, ts.SignatureKind.Call).length > 0
    ) {
      return false;
    }
    visited.add(member);
    const parts = intersectionConstituents(member);
    return (
      parts.length > 0 &&
      parts.every((item) =>
        isJsonSerializableType(
          ctx,
          item,
          visited,
          allowUndefined,
          allowDynamic,
        ),
      )
    );
  }
  if (
    allowDynamic &&
    isTypeFlagSet(member, ts.TypeFlags.Any | ts.TypeFlags.Unknown)
  ) {
    return true;
  }
  if (allowUndefined && isTypeFlagSet(member, ts.TypeFlags.Undefined)) {
    return true;
  }
  if (
    isTypeFlagSet(
      member,
      ts.TypeFlags.BigIntLike |
        ts.TypeFlags.ESSymbolLike |
        ts.TypeFlags.Void |
        ts.TypeFlags.Undefined |
        ts.TypeFlags.Never,
    )
  ) {
    return false;
  }
  if (
    isTypeFlagSet(
      member,
      ts.TypeFlags.StringLike |
        ts.TypeFlags.NumberLike |
        ts.TypeFlags.BooleanLike |
        ts.TypeFlags.Null |
        ts.TypeFlags.NonPrimitive,
    )
  ) {
    return true;
  }
  if (isTypeFlagSet(member, ts.TypeFlags.Object)) {
    if (
      ctx.checker.getSignaturesOfType(member, ts.SignatureKind.Call).length > 0
    ) {
      return false;
    }
    if (NON_JSON_BUILTINS.has(member.symbol?.name ?? "")) {
      return false;
    }

    visited.add(member);
    if (ctx.checker.isTupleType(member)) {
      return (
        isTypeReference(member) ? ctx.checker.getTypeArguments(member) : []
      ).every((item) =>
        isJsonSerializableType(ctx, item, visited, false, true),
      );
    }
    if (
      ctx.checker.isArrayType(member) ||
      member.symbol?.name === "ReadonlyArray"
    ) {
      const elemType =
        (isTypeReference(member)
          ? ctx.checker.getTypeArguments(member)[0]
          : undefined) ??
        ctx.checker.getIndexTypeOfType(member, ts.IndexKind.Number);
      return elemType
        ? isJsonSerializableType(ctx, elemType, visited, false, true)
        : true;
    }

    const stringIndexType = ctx.checker.getIndexTypeOfType(
      member,
      ts.IndexKind.String,
    );
    if (
      stringIndexType &&
      !isJsonSerializableType(ctx, stringIndexType, visited, false, true)
    ) {
      return false;
    }
    const numberIndexType = ctx.checker.getIndexTypeOfType(
      member,
      ts.IndexKind.Number,
    );
    if (
      numberIndexType &&
      !isJsonSerializableType(ctx, numberIndexType, visited, false, true)
    ) {
      return false;
    }
    for (const prop of ctx.checker.getPropertiesOfType(member)) {
      const propType = ctx.checker.getTypeOfSymbol(prop);
      const isOptional = isSymbolFlagSet(prop, ts.SymbolFlags.Optional);
      if (!isJsonSerializableType(ctx, propType, visited, isOptional, true)) {
        return false;
      }
    }
    return true;
  }
  return false;
}

/**
 * Checks whether an aliased or compound TypeScript type node includes `null` or `undefined`.
 * @param ctx - Entity property context.
 * @param node - Type AST node.
 * @returns True when the resolved type union contains `null` or `undefined`.
 */
export function hasResolvedNullishType(
  ctx: EntityPropertyContext,
  node: TSESTree.TypeNode,
): boolean {
  try {
    const tsNode = ctx.parserServices.esTreeNodeToTSNodeMap.get(node);
    if (!ts.isTypeNode(tsNode)) {
      return false;
    }
    const resolved = ctx.checker.getTypeFromTypeNode(tsNode);
    return unionConstituents(resolved).some((member) =>
      isTypeFlagSet(member, ts.TypeFlags.Null | ts.TypeFlags.Undefined),
    );
  } catch {
    return false;
  }
}

/**
 * Classifies a homogeneous primitive/literal union TypeScript type.
 * @param type - TypeScript type.
 * @returns Scalar kind (`string`, `number`, `boolean`, or `bigint`), or null.
 */
function classifyScalarTsType(
  type: ts.Type,
): "string" | "number" | "boolean" | "bigint" | null {
  const parts = unionConstituents(type);
  if (parts.length === 0) {
    return null;
  }
  const matchesScalarFlag = (member: ts.Type, flag: ts.TypeFlags): boolean =>
    isTypeFlagSet(member, flag) ||
    (isIntersectionType(member) &&
      intersectionConstituents(member).some((part) =>
        isTypeFlagSet(part, flag),
      ));
  const isHomogeneous = (flag: ts.TypeFlags) =>
    parts.every((member) => matchesScalarFlag(member, flag));
  if (isHomogeneous(ts.TypeFlags.StringLike)) {
    return "string";
  }
  if (isHomogeneous(ts.TypeFlags.NumberLike)) {
    return "number";
  }
  if (isHomogeneous(ts.TypeFlags.BooleanLike)) {
    return "boolean";
  }
  if (isHomogeneous(ts.TypeFlags.BigIntLike)) {
    return "bigint";
  }
  return null;
}

/**
 * Checks whether an `@EncryptedProperty` / `EncryptedType` property has a string-compatible type.
 * @param ctx - Entity property context.
 * @param property - Class property AST node.
 * @returns True when unannotated without initializer, `any`, or non-nullably string-compatible.
 */
export function isEncryptedPropertyStringCompatible(
  ctx: EntityPropertyContext,
  property: TSESTree.PropertyDefinition,
): boolean {
  let typeNode = property.typeAnnotation?.typeAnnotation;
  if (!typeNode && property.value === null) {
    return true;
  }
  while (
    typeNode?.type === AST_NODE_TYPES.TSTypeReference &&
    (ctx.coreName(typeNode.typeName) === "Opt" ||
      ctx.coreName(typeNode.typeName) === "Ref") &&
    typeNode.typeArguments?.params[0]
  ) {
    typeNode = typeNode.typeArguments.params[0];
  }
  const tsNode = ctx.parserServices.esTreeNodeToTSNodeMap.get(
    typeNode ?? property,
  );
  const rawType = ts.isTypeNode(tsNode)
    ? ctx.checker.getTypeFromTypeNode(tsNode)
    : ctx.checker.getTypeAtLocation(tsNode);
  if (isTypeFlagSet(rawType, ts.TypeFlags.Any)) {
    return true;
  }
  const nonNullableType = ctx.checker.getNonNullableType(rawType);
  return classifyScalarTsType(nonNullableType) === "string";
}

/**
 * Classifies the MikroORM storage column type for a TypeScript array element type.
 * @param ctx - Entity property context.
 * @param elemType - Resolved TypeScript array element type.
 * @returns Inferred `propertyType`, scalar element name, or unsupported-union flag.
 */
export function classifyArrayElementTsType(
  ctx: EntityPropertyContext,
  elemType: ts.Type,
): {
  propertyType: string | null;
  arrayElementTypeName?: string;
  unsupportedUnion?: boolean;
} {
  const elemKind = classifyScalarTsType(elemType);
  if (elemKind === "string" || elemKind === "number") {
    return { propertyType: "t.array", arrayElementTypeName: elemKind };
  }
  if (elemKind === "boolean") {
    return { propertyType: "t.json", arrayElementTypeName: "boolean" };
  }
  if (elemKind === "bigint") {
    return { propertyType: null, unsupportedUnion: true };
  }
  return isJsonSerializableType(ctx, elemType)
    ? { propertyType: "t.json" }
    : { propertyType: null, unsupportedUnion: true };
}

/**
 * Infers the MikroORM column type from a resolved TypeScript type node.
 * @param ctx - Entity property context.
 * @param node - TypeScript AST type node.
 * @returns Inferred property type metadata.
 */
export function inferPropertyTypeFromResolvedTsType(
  ctx: EntityPropertyContext,
  node: TSESTree.TypeNode,
): {
  propertyType: string | null;
  arrayElementTypeName?: string;
  unsupportedUnion?: boolean;
} {
  try {
    const tsNode = ctx.parserServices.esTreeNodeToTSNodeMap.get(node);
    if (!ts.isTypeNode(tsNode)) {
      return { propertyType: null };
    }
    const resolved = ctx.checker.getNonNullableType(
      ctx.checker.getTypeFromTypeNode(tsNode),
    );
    if (
      isTypeFlagSet(
        resolved,
        ts.TypeFlags.Any |
          ts.TypeFlags.Unknown |
          ts.TypeFlags.Never |
          ts.TypeFlags.Void,
      )
    ) {
      return { propertyType: null };
    }
    const scalarKind = classifyScalarTsType(resolved);
    if (scalarKind !== null) {
      return { propertyType: getPropertyType(scalarKind) };
    }
    if (resolved.isUnion()) {
      if (resolved.types.length === 0) {
        return { propertyType: null };
      }
      // Heterogeneous JSON-serializable union (e.g. string | boolean | number | object) requires JSON storage;
      // unions with non-JSON-serializable members (e.g. string | bigint, string | bigint[], boolean | Date) require an explicit custom Type.
      return resolved.types.every((member) =>
        isJsonSerializableType(ctx, member),
      )
        ? { propertyType: "t.json" }
        : { propertyType: null, unsupportedUnion: true };
    }
    // Resolved array / ReadonlyArray type aliases (e.g. type Tags = readonly string[] or readonly ("a" | "b")[])
    if (
      ctx.checker.isArrayType(resolved) ||
      resolved.symbol?.name === "ReadonlyArray"
    ) {
      const elemType =
        (isTypeReference(resolved)
          ? ctx.checker.getTypeArguments(resolved)[0]
          : undefined) ??
        ctx.checker.getIndexTypeOfType(resolved, ts.IndexKind.Number);
      if (!elemType) {
        return { propertyType: null };
      }
      return classifyArrayElementTsType(ctx, elemType);
    }
    const isPlainObjectConstituent = (part: ts.Type): boolean =>
      isTypeFlagSet(part, ts.TypeFlags.Object) &&
      !(part.symbol && isSymbolFlagSet(part.symbol, ts.SymbolFlags.Class)) &&
      ctx.checker.getSignaturesOfType(part, ts.SignatureKind.Call).length ===
        0 &&
      !NON_JSON_BUILTINS.has(part.symbol?.name ?? "") &&
      part.symbol?.name !== "Array" &&
      part.symbol?.name !== "ReadonlyArray";
    if (isIntersectionType(resolved)) {
      const parts = intersectionConstituents(resolved);
      if (
        parts.length > 0 &&
        parts.every(isPlainObjectConstituent) &&
        (ctx.checker.getPropertiesOfType(resolved).length > 0 ||
          ctx.checker.getIndexInfosOfType(resolved).length > 0)
      ) {
        return isJsonSerializableType(ctx, resolved)
          ? { propertyType: "t.json" }
          : { propertyType: null, unsupportedUnion: true };
      }
      return { propertyType: null };
    }
    // Plain non-class object/interface/tuple types (excluding classes, arrays, built-in objects)
    if (
      isPlainObjectConstituent(resolved) &&
      (ctx.checker.isTupleType(resolved) ||
        ctx.checker.getPropertiesOfType(resolved).length > 0 ||
        ctx.checker.getIndexInfosOfType(resolved).length > 0) &&
      isJsonSerializableType(ctx, resolved)
    ) {
      return { propertyType: "t.json" };
    }
    return { propertyType: null };
  } catch {
    return { propertyType: null };
  }
}
