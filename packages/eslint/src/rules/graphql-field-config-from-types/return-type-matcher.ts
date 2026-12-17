import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import {
  intersectionConstituents,
  isObjectFlagSet,
  isSymbolFlagSet,
  isTypeFlagSet,
  isTypeReference,
} from "ts-api-utils";
import * as ts from "typescript";

import { getImportedName } from "../../utils/imports.js";
import {
  BUILT_IN_JS_CONSTRUCTORS,
  GRAPHQL_MODULES,
  type GraphqlFieldContext,
  hasClassSymbol,
  isDefaultLibraryType,
  isUnusableType,
  JSON_MODULE,
  resolveAliasedSymbol,
  unwrapTypeAssertions,
} from "./shared.js";
import { stripExplicitNullish } from "./ts-type-helpers.js";
import {
  areTypesEquivalent,
  collectLiteralValues,
  isPrimitiveEnumValueType,
  literalSetsEqual,
  matchesMappedRecordAliasValue,
} from "./type-equivalence.js";

/**
 * Extracts `TInternal` from a `GraphQLScalarType<TInternal, TExternal>` or subclass.
 * @param typeChecker - TypeScript type checker.
 * @param type - TypeScript type to inspect.
 * @param visited - Cycle-guard set.
 * @returns Internal TypeScript type, or null.
 */
function extractGraphQLScalarInternalType(
  typeChecker: ts.TypeChecker,
  type: ts.Type,
  visited = new Set<ts.Type>(),
): ts.Type | null {
  if (visited.has(type)) {
    return null;
  }
  visited.add(type);
  if (type.symbol?.name === "GraphQLScalarType" && isTypeReference(type)) {
    const internal = typeChecker.getTypeArguments(type)[0];
    return internal && !isUnusableType(internal) ? internal : null;
  }
  if (type.isIntersection()) {
    for (const member of type.types) {
      const found = extractGraphQLScalarInternalType(
        typeChecker,
        member,
        visited,
      );
      if (found) {
        return found;
      }
    }
  }
  if (type.isClassOrInterface()) {
    for (const base of typeChecker.getBaseTypes(type)) {
      const found = extractGraphQLScalarInternalType(
        typeChecker,
        base,
        visited,
      );
      if (found) {
        return found;
      }
    }
  }
  return null;
}

/**
 * Validates that a constructed instance type is usable and not a disallowed default-library type.
 * @param ctx - GraphQL field context.
 * @param exprType - Expression TypeScript type.
 * @param instanceType - Constructed return or prototype type.
 * @returns Accepted instance type, or null.
 */
function acceptConstructedInstanceType(
  ctx: GraphqlFieldContext,
  exprType: ts.Type,
  instanceType: ts.Type,
): ts.Type | null {
  if (isUnusableType(instanceType)) {
    return null;
  }
  // Reject standard-library JS constructors (Object, Number, Array, RegExp, etc.),
  // regardless of how they are reached (e.g. globalThis.Object or const NativeObject = Object).
  // Only Date is mapped by @nestjs/graphql as a built-in scalar constructor.
  if (
    instanceType.symbol?.name !== "Date" &&
    (isDefaultLibraryType(ctx, exprType) ||
      isDefaultLibraryType(ctx, instanceType))
  ) {
    return null;
  }
  return instanceType;
}

/**
 * Extracts the constructed instance type from a class constructor or `EntityClass<T>` intersection.
 * @param ctx - GraphQL field context.
 * @param typeChecker - TypeScript type checker.
 * @param type - Runtime constructor expression type.
 * @param location - TypeScript AST node for property lookup.
 * @returns Constructed instance type, or null.
 */
function extractConstructedInstanceType(
  ctx: GraphqlFieldContext,
  typeChecker: ts.TypeChecker,
  type: ts.Type,
  location: ts.Node,
): ts.Type | null {
  const constructSignatures = typeChecker.getSignaturesOfType(
    type,
    ts.SignatureKind.Construct,
  );
  if (constructSignatures.length > 0) {
    return acceptConstructedInstanceType(
      ctx,
      type,
      constructSignatures[0].getReturnType(),
    );
  }

  // Constructor-like intersections such as MikroORM's EntityClass<T> = Function & { prototype: T }
  const members = intersectionConstituents(type);
  const isFunctionLike =
    typeChecker.getSignaturesOfType(type, ts.SignatureKind.Call).length > 0 ||
    members.some((member) => member.symbol?.name === "Function");
  if (!isFunctionLike) {
    return null;
  }
  for (const member of members) {
    if (member.symbol?.name === "Function") {
      continue;
    }
    const proto = typeChecker.getPropertyOfType(member, "prototype");
    if (!proto) {
      continue;
    }
    const protoType = typeChecker.getTypeOfSymbolAtLocation(proto, location);
    const accepted = acceptConstructedInstanceType(ctx, type, protoType);
    if (accepted) {
      return accepted;
    }
  }
  return null;
}

/**
 * Checks whether a runtime expression represents a TypeScript enum or enum map matching `propType`.
 * @param typeChecker - TypeScript type checker.
 * @param exprNode - Runtime expression AST node.
 * @param exprType - Runtime expression TypeScript type.
 * @param propType - Declared property TypeScript type.
 * @param location - TypeScript AST node for enum property type lookup.
 * @param propTypeNode - Optional property TypeScript AST type node.
 * @returns True when `exprNode` is an enum matching `propType`.
 */
function matchesEnumObjectType(
  typeChecker: ts.TypeChecker,
  exprNode: TSESTree.Node,
  exprType: ts.Type,
  propType: ts.Type,
  location: ts.Node,
  propTypeNode?: ts.TypeNode,
): boolean {
  if (exprNode.type === AST_NODE_TYPES.ObjectExpression) {
    return false;
  }

  // 1. TypeScript enum declaration (e.g. enum Status { ACTIVE = "ACTIVE" })
  if (
    exprType.symbol &&
    isSymbolFlagSet(exprType.symbol, ts.SymbolFlags.Enum)
  ) {
    const declared = typeChecker.getDeclaredTypeOfSymbol(exprType.symbol);
    if (areTypesEquivalent(typeChecker, propType, declared)) {
      return true;
    }
    const enumValues = new Set<string | number>();
    let allLiterals = true;
    for (const prop of typeChecker.getPropertiesOfType(exprType)) {
      if (!isSymbolFlagSet(prop, ts.SymbolFlags.EnumMember)) {
        continue;
      }
      const memberType = typeChecker.getTypeOfSymbolAtLocation(prop, location);
      if (memberType.isStringLiteral() || memberType.isNumberLiteral()) {
        enumValues.add(memberType.value);
      } else {
        allLiterals = false;
        break;
      }
    }
    if (allLiterals) {
      return literalSetsEqual(enumValues, collectLiteralValues(propType));
    }
    return false;
  }

  // 2. Runtime enum object map (Record<string, string>, OrderFieldType<Entity>, or `as const` map)
  if (!isTypeFlagSet(exprType, ts.TypeFlags.Object)) {
    return false;
  }
  if (
    typeChecker.isArrayType(exprType) ||
    typeChecker.isTupleType(exprType) ||
    hasClassSymbol(exprType) ||
    typeChecker.getSignaturesOfType(exprType, ts.SignatureKind.Construct)
      .length > 0 ||
    typeChecker.getSignaturesOfType(exprType, ts.SignatureKind.Call).length > 0
  ) {
    return false;
  }
  if (
    ["Date", "RegExp", "Map", "Set", "Promise", "GraphQLScalarType"].includes(
      exprType.symbol?.name ?? "",
    )
  ) {
    return false;
  }

  // 2a. Concrete string index signature (e.g. Record<string, string>)
  const stringIndexType = typeChecker.getIndexTypeOfType(
    exprType,
    ts.IndexKind.String,
  );
  if (stringIndexType) {
    return (
      isPrimitiveEnumValueType(typeChecker, stringIndexType) &&
      areTypesEquivalent(typeChecker, propType, stringIndexType)
    );
  }

  // 2b. Generic mapped type (e.g. Record<K, V> or OrderFieldType<Entity> = Record<OrderFieldKey<T>, OrderFieldValue<T>>)
  if (isObjectFlagSet(exprType as ts.ObjectType, ts.ObjectFlags.Mapped)) {
    if (
      exprType.aliasSymbol?.name === "Record" &&
      exprType.aliasTypeArguments?.length === 2
    ) {
      const valType = exprType.aliasTypeArguments[1];
      return (
        isPrimitiveEnumValueType(typeChecker, valType) &&
        areTypesEquivalent(typeChecker, propType, valType)
      );
    }
    return matchesMappedRecordAliasValue(
      typeChecker,
      exprType,
      propType,
      propTypeNode,
    );
  }

  // 2c. Plain `as const` enum object literal (e.g. const Status = { OPEN: "open", CLOSED: "closed" } as const)
  const properties = typeChecker.getPropertiesOfType(exprType);
  if (properties.length > 0) {
    const objectValues = new Set<string | number>();
    for (const prop of properties) {
      const memberType = typeChecker.getTypeOfSymbolAtLocation(prop, location);
      if (memberType.isStringLiteral() || memberType.isNumberLiteral()) {
        objectValues.add(memberType.value);
      } else {
        return false;
      }
    }
    return literalSetsEqual(objectValues, collectLiteralValues(propType));
  }

  return false;
}

/**
 * Resolves the effective TypeScript type of a runtime callback return expression.
 * @param typeChecker - TypeScript type checker.
 * @param tsExpr - TypeScript AST node.
 * @returns Resolved usable TypeScript type, or null.
 */
function resolveRuntimeExpressionType(
  typeChecker: ts.TypeChecker,
  tsExpr: ts.Node,
): ts.Type | null {
  let exprType = typeChecker.getTypeAtLocation(tsExpr);
  if (isUnusableType(exprType)) {
    const sym = resolveAliasedSymbol(typeChecker, tsExpr);
    if (sym) {
      exprType = typeChecker.getTypeOfSymbolAtLocation(sym, tsExpr);
    }
  }
  return isUnusableType(exprType) ? null : exprType;
}

/**
 * Resolves runtime and declared TypeScript types for `@Field(() => expr)` comparison.
 * @param ctx - GraphQL field context.
 * @param innerExprNode - Unwrapped callback return expression AST node.
 * @param typeNode - Optional property AST type node.
 * @param explicitPropType - Optional pre-resolved property type.
 * @returns Resolved type bundle, or null when built-in/unresolvable.
 */
function resolveCustomReturnTypes(
  ctx: GraphqlFieldContext,
  innerExprNode: TSESTree.Node,
  typeNode?: TSESTree.TypeNode,
  explicitPropType?: ts.Type,
): {
  typeChecker: ts.TypeChecker;
  exprNode: TSESTree.Node;
  tsExpr: ts.Node;
  tsTarget?: ts.TypeNode;
  exprType: ts.Type;
  propType: ts.Type;
  rawPropType: ts.Type;
} | null {
  if (!ctx.checker || !ctx.esTreeNodeToTSNodeMap) {
    return null;
  }
  const unwrapped = unwrapTypeAssertions(innerExprNode);
  if (
    unwrapped.type === AST_NODE_TYPES.Identifier &&
    BUILT_IN_JS_CONSTRUCTORS.has(unwrapped.name) &&
    !ctx.hasDeclaredBinding(unwrapped)
  ) {
    return null;
  }
  const importedScalar = getImportedName(
    ctx.source,
    [...GRAPHQL_MODULES, JSON_MODULE],
    unwrapped,
    ctx.filename,
  );
  if (
    importedScalar &&
    ["Int", "Float", "ID", "GraphQLJSONObject"].includes(importedScalar)
  ) {
    return null;
  }
  const tsExpr = ctx.esTreeNodeToTSNodeMap.get(unwrapped);
  let tsTarget: ts.TypeNode | undefined;
  let rawPropType: ts.Type | undefined = explicitPropType;
  if (typeNode) {
    const mappedTarget = ctx.esTreeNodeToTSNodeMap.get(typeNode);
    if (ts.isTypeNode(mappedTarget)) {
      tsTarget = mappedTarget;
      rawPropType ??= ctx.checker.getTypeFromTypeNode(mappedTarget);
    }
  }
  if (!rawPropType) {
    return null;
  }
  const exprType = resolveRuntimeExpressionType(ctx.checker, tsExpr);
  const propType = stripExplicitNullish(ctx.checker, rawPropType);
  if (!exprType || isUnusableType(propType)) {
    return null;
  }
  return {
    typeChecker: ctx.checker,
    exprNode: unwrapped,
    tsExpr,
    tsTarget,
    exprType,
    propType,
    rawPropType,
  };
}

/**
 * Checks whether a runtime `@Field(() => ...)` return expression matches the property type.
 * @param ctx - GraphQL field context.
 * @param innerExprNode - Runtime GraphQL return-type expression inside `@Field(() => ...)`.
 * @param targetTypeNode - Property TypeScript AST type node.
 * @param scalarOnly - Restricts matching to `GraphQLScalarType<TInternal, TExternal>`.
 * @param explicitPropType - Pre-resolved non-nullable TypeScript element type.
 * @param alternateRawPropType - Pre-resolved raw item TypeScript type including nullability.
 * @returns True when the runtime GraphQL type matches the declared TypeScript type.
 */
export function matchesGraphqlReturnType(
  ctx: GraphqlFieldContext,
  innerExprNode: TSESTree.Node,
  targetTypeNode: TSESTree.TypeNode | undefined,
  scalarOnly = false,
  explicitPropType?: ts.Type,
  alternateRawPropType?: ts.Type,
): boolean {
  const resolved = resolveCustomReturnTypes(
    ctx,
    innerExprNode,
    targetTypeNode,
    explicitPropType,
  );
  if (!resolved) {
    return false;
  }
  const {
    typeChecker,
    exprNode,
    tsExpr,
    tsTarget,
    exprType,
    propType,
    rawPropType,
  } = resolved;

  // A. Custom GraphQLScalarType<TInternal, TExternal>
  const scalarInternalType = extractGraphQLScalarInternalType(
    typeChecker,
    exprType,
  );
  if (scalarInternalType) {
    const rawCandidate = alternateRawPropType ?? rawPropType;
    return (
      areTypesEquivalent(typeChecker, propType, scalarInternalType) ||
      (rawCandidate !== propType &&
        areTypesEquivalent(typeChecker, rawCandidate, scalarInternalType))
    );
  }
  if (scalarOnly) {
    return false;
  }

  // B. Runtime class / Type<T> / EntityClass<T>
  const instanceType = extractConstructedInstanceType(
    ctx,
    typeChecker,
    exprType,
    tsExpr,
  );
  if (instanceType) {
    if (
      hasClassSymbol(instanceType) &&
      hasClassSymbol(propType) &&
      instanceType.symbol !== propType.symbol
    ) {
      return false;
    }
    return areTypesEquivalent(typeChecker, propType, instanceType);
  }

  // C. GraphQL union created via `createUnionType(...)` (`Union<T>` = union of class instances)
  if (
    exprType.isUnion() &&
    exprType.types.length >= 2 &&
    exprType.types.every(
      (member) => hasClassSymbol(member) && !isDefaultLibraryType(ctx, member),
    )
  ) {
    return areTypesEquivalent(typeChecker, propType, exprType);
  }

  if (exprType.symbol?.name === "DynamicEnumType") {
    return typeChecker.isTypeAssignableTo(
      propType,
      typeChecker.getStringType(),
    );
  }

  // Native GraphQL enums have no generic parameter for their internal values.
  if (exprType.symbol?.name === "GraphQLEnumType") {
    return isPrimitiveEnumValueType(typeChecker, propType);
  }

  // D. TypeScript enum or GraphQL enum object map
  return matchesEnumObjectType(
    typeChecker,
    exprNode,
    exprType,
    propType,
    tsExpr,
    tsTarget,
  );
}
