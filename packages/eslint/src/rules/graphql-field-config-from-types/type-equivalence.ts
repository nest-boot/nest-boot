import {
  isTypeFlagSet,
  isTypeReference,
  unionConstituents,
} from "ts-api-utils";
import * as ts from "typescript";

import {
  hasBroadNumberMember,
  hasClassSymbol,
  hasEnumLikeMember,
  isUnusableType,
  resolveAliasedSymbol,
} from "./shared.js";
import { extractArrayElementTsType } from "./ts-type-helpers.js";

/**
 * Checks whether two TypeScript types are structurally and mutually equivalent.
 * @param typeChecker - TypeScript type checker.
 * @param a - Left TypeScript type.
 * @param b - Right TypeScript type.
 * @param visited - Cycle-guard matrix.
 * @returns True when `a` and `b` represent equivalent non-`any` types.
 */
export function areTypesEquivalent(
  typeChecker: ts.TypeChecker,
  a: ts.Type,
  b: ts.Type,
  visited = new Map<ts.Type, Set<ts.Type>>(),
): boolean {
  if (
    isTypeFlagSet(a, ts.TypeFlags.Any) ||
    isTypeFlagSet(b, ts.TypeFlags.Any)
  ) {
    return false;
  }
  if (a === b) {
    return true;
  }
  if (isUnusableType(a) || isUnusableType(b)) {
    return false;
  }
  // TypeScript treats broad `number` and numeric enums as mutually assignable;
  // reject those pairs so unconstrained numbers cannot match finite numeric enums.
  if (
    hasBroadNumberMember(a) !== hasBroadNumberMember(b) &&
    (hasEnumLikeMember(a) || hasEnumLikeMember(b))
  ) {
    return false;
  }
  const seenForA = visited.get(a);
  if (seenForA?.has(b)) {
    return true;
  }
  if (
    !typeChecker.isTypeAssignableTo(a, b) ||
    !typeChecker.isTypeAssignableTo(b, a)
  ) {
    return false;
  }
  if (seenForA) {
    seenForA.add(b);
  } else {
    visited.set(a, new Set([b]));
  }
  if (a.isUnion() && b.isUnion()) {
    for (const memberA of a.types) {
      const matchesInB = b.types.filter(
        (memberB) =>
          typeChecker.isTypeAssignableTo(memberA, memberB) &&
          typeChecker.isTypeAssignableTo(memberB, memberA),
      );
      if (
        matchesInB.length > 0 &&
        !matchesInB.some((memberB) =>
          areTypesEquivalent(typeChecker, memberA, memberB, visited),
        )
      ) {
        return false;
      }
    }
    return true;
  }
  const elemA = extractArrayElementTsType(typeChecker, a);
  const elemB = extractArrayElementTsType(typeChecker, b);
  if (elemA && elemB) {
    return areTypesEquivalent(typeChecker, elemA, elemB, visited);
  }
  if (typeChecker.isTupleType(a) && typeChecker.isTupleType(b)) {
    const argsA = isTypeReference(a) ? typeChecker.getTypeArguments(a) : [];
    const argsB = isTypeReference(b) ? typeChecker.getTypeArguments(b) : [];
    return (
      argsA.length === argsB.length &&
      argsA.every((arg, index) =>
        areTypesEquivalent(typeChecker, arg, argsB[index], visited),
      )
    );
  }
  if (
    isTypeFlagSet(a, ts.TypeFlags.Object | ts.TypeFlags.Intersection) &&
    isTypeFlagSet(b, ts.TypeFlags.Object | ts.TypeFlags.Intersection)
  ) {
    if (hasClassSymbol(a) && hasClassSymbol(b) && a.symbol !== b.symbol) {
      return false;
    }
    if (
      isTypeReference(a) &&
      isTypeReference(b) &&
      a.symbol &&
      a.symbol === b.symbol
    ) {
      const argsA = typeChecker.getTypeArguments(a);
      const argsB = typeChecker.getTypeArguments(b);
      return (
        argsA.length === argsB.length &&
        argsA.every((arg, index) =>
          areTypesEquivalent(typeChecker, arg, argsB[index], visited),
        )
      );
    }
    const strIndexA = typeChecker.getIndexTypeOfType(a, ts.IndexKind.String);
    const strIndexB = typeChecker.getIndexTypeOfType(b, ts.IndexKind.String);
    if (
      strIndexA &&
      strIndexB &&
      !areTypesEquivalent(typeChecker, strIndexA, strIndexB, visited)
    ) {
      return false;
    }
    const numIndexA = typeChecker.getIndexTypeOfType(a, ts.IndexKind.Number);
    const numIndexB = typeChecker.getIndexTypeOfType(b, ts.IndexKind.Number);
    if (
      numIndexA &&
      numIndexB &&
      !areTypesEquivalent(typeChecker, numIndexA, numIndexB, visited)
    ) {
      return false;
    }
    if (!(hasClassSymbol(a) && hasClassSymbol(b))) {
      const propsA = typeChecker.getPropertiesOfType(a);
      const propsB = typeChecker.getPropertiesOfType(b);
      if (propsA.length !== propsB.length) {
        return false;
      }
      for (const propA of propsA) {
        const propB = typeChecker.getPropertyOfType(b, propA.name);
        if (
          !propB ||
          !areTypesEquivalent(
            typeChecker,
            typeChecker.getTypeOfSymbol(propA),
            typeChecker.getTypeOfSymbol(propB),
            visited,
          )
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

/**
 * Checks whether `type` consists solely of string, number, or enum-like values.
 * @param typeChecker - TypeScript type checker.
 * @param type - TypeScript type to check.
 * @returns True when compatible with GraphQL enum member values.
 */
export function isPrimitiveEnumValueType(
  typeChecker: ts.TypeChecker,
  type: ts.Type,
): boolean {
  if (isUnusableType(type)) {
    return false;
  }
  if (type.isUnion()) {
    return (
      type.types.length > 0 &&
      type.types.every((member) =>
        isPrimitiveEnumValueType(typeChecker, member),
      )
    );
  }
  if (
    isTypeFlagSet(
      type,
      ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.EnumLike,
    )
  ) {
    return true;
  }
  const constraint = typeChecker.getBaseConstraintOfType(type);
  return constraint !== undefined && constraint !== type
    ? isPrimitiveEnumValueType(typeChecker, constraint)
    : false;
}

/**
 * Collects all string or numeric literal values from a union type.
 * @param type - TypeScript type.
 * @returns Set of literal values, or null if any member is non-literal.
 */
export function collectLiteralValues(
  type: ts.Type,
): Set<string | number> | null {
  const parts = unionConstituents(type);
  if (parts.length === 0) {
    return null;
  }
  const values = new Set<string | number>();
  for (const part of parts) {
    if (!part.isStringLiteral() && !part.isNumberLiteral()) {
      return null;
    }
    values.add(part.value);
  }
  return values;
}

/**
 * Checks whether two literal value sets are non-empty and contain identical members.
 * @param left - Left literal value set.
 * @param right - Right literal value set.
 * @returns True when both sets exist, are non-empty, and match element-for-element.
 */
export function literalSetsEqual(
  left: Set<string | number> | null,
  right: Set<string | number> | null,
): boolean {
  if (!left || !right || left.size === 0 || left.size !== right.size) {
    return false;
  }
  for (const value of left) {
    if (!right.has(value)) {
      return false;
    }
  }
  return true;
}

/**
 * Matches generic `Record<K, ValueAlias<...>>` enum objects against an instantiated property alias.
 * @param typeChecker - TypeScript type checker.
 * @param exprType - Runtime enum object TypeScript type.
 * @param propType - Declared property TypeScript type.
 * @param propTypeNode - Optional property AST type node.
 * @returns True when the mapped record value alias matches `propType`.
 */
export function matchesMappedRecordAliasValue(
  typeChecker: ts.TypeChecker,
  exprType: ts.Type,
  propType: ts.Type,
  propTypeNode?: ts.TypeNode,
): boolean {
  const aliasDecl = exprType.aliasSymbol?.declarations?.find(
    ts.isTypeAliasDeclaration,
  );
  if (
    !aliasDecl ||
    !ts.isTypeReferenceNode(aliasDecl.type) ||
    !ts.isIdentifier(aliasDecl.type.typeName) ||
    aliasDecl.type.typeName.text !== "Record" ||
    aliasDecl.type.typeArguments?.length !== 2
  ) {
    return false;
  }

  const valueTypeNode = aliasDecl.type.typeArguments[1];
  const declaredValueType = typeChecker.getTypeFromTypeNode(valueTypeNode);
  if (
    !isPrimitiveEnumValueType(typeChecker, declaredValueType) ||
    !isPrimitiveEnumValueType(typeChecker, propType)
  ) {
    return false;
  }
  if (
    !aliasDecl.typeParameters?.length ||
    !ts.isTypeReferenceNode(valueTypeNode)
  ) {
    return false;
  }

  const targetSym = resolveAliasedSymbol(typeChecker, valueTypeNode.typeName);
  if (!targetSym) {
    return false;
  }

  // If TypeScript expanded the property alias (e.g. to Extract<...>), inspect its AST type reference.
  let propAliasSym = propType.aliasSymbol;
  let propArgs = propType.aliasTypeArguments;
  if (
    targetSym !== propAliasSym &&
    propTypeNode &&
    ts.isTypeReferenceNode(propTypeNode)
  ) {
    const refSym = resolveAliasedSymbol(typeChecker, propTypeNode.typeName);
    if (refSym === targetSym) {
      propAliasSym = refSym;
      propArgs = (propTypeNode.typeArguments ?? []).map((arg) =>
        typeChecker.getTypeFromTypeNode(arg),
      );
    }
  }
  if (targetSym !== propAliasSym) {
    return false;
  }

  const declaredParams = aliasDecl.typeParameters;
  const instantiatedArgs = exprType.aliasTypeArguments ?? [];
  const valueArgNodes = valueTypeNode.typeArguments ?? [];
  const actualPropArgs = propArgs ?? [];
  if (
    declaredParams.length !== instantiatedArgs.length ||
    valueArgNodes.length !== actualPropArgs.length
  ) {
    return false;
  }

  const paramMap = new Map<ts.Symbol, ts.Type>();
  declaredParams.forEach((param, index) => {
    const paramSym = typeChecker.getSymbolAtLocation(param.name);
    if (paramSym) {
      paramMap.set(paramSym, instantiatedArgs[index]);
    }
  });

  return valueArgNodes.every((argNode, index) => {
    const argSym =
      ts.isTypeReferenceNode(argNode) && !argNode.typeArguments?.length
        ? typeChecker.getSymbolAtLocation(argNode.typeName)
        : undefined;
    const substituted =
      (argSym ? paramMap.get(argSym) : undefined) ??
      typeChecker.getTypeFromTypeNode(argNode);
    return areTypesEquivalent(typeChecker, substituted, actualPropArgs[index]);
  });
}
