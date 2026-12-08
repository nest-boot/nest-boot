import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { isTypeFlagSet, unionConstituents } from "ts-api-utils";
import * as ts from "typescript";

import { getImportedName } from "../../utils/imports.js";
import {
  type ColumnTypeSpec,
  CRYPT_MODULE,
  type EntityPropertyContext,
  FULL_TEXT_MODULES,
  isStaticUndefined,
  NUMBER_COLUMN_TYPES,
  type ParsedPropertyDecorator,
  resolveStringLiteralValue,
  type RuntimeTypeSpec,
  STRING_COLUMN_TYPES,
  type TypeInfo,
} from "./shared.js";

/**
 * Resolves column type constructor/reference metadata from a decorator `type` option.
 * @param ctx - Entity property context.
 * @param typeConfig - Formatted `type` option text.
 * @param typeNode - AST expression passed to `type`.
 * @returns Normalized column type specification.
 */
export function resolveColumnTypeSpec(
  ctx: EntityPropertyContext,
  typeConfig: string | null,
  typeNode?: TSESTree.Node,
): ColumnTypeSpec {
  if (!typeNode || !typeConfig) {
    return {
      canonical: null,
      isNew: false,
      hasModeArg: false,
      mode: null,
      isCustomStringType: false,
    };
  }

  const isNew = typeNode.type === AST_NODE_TYPES.NewExpression;
  const target = isNew ? typeNode.callee : typeNode;
  const firstArg = isNew ? typeNode.arguments.at(0) : undefined;
  const hasModeArg =
    firstArg !== undefined && !isStaticUndefined(ctx, firstArg);
  const mode = hasModeArg ? resolveStringLiteralValue(ctx, firstArg) : null;

  if (
    getImportedName(ctx.source, FULL_TEXT_MODULES, target, ctx.filename) ===
    "FullTextType"
  ) {
    return {
      canonical: "FullTextType",
      isNew,
      hasModeArg,
      mode,
      firstArg,
      isCustomStringType: true,
    };
  }

  if (
    getImportedName(ctx.source, CRYPT_MODULE, target, ctx.filename) ===
    "EncryptedType"
  ) {
    return {
      canonical: "EncryptedType",
      isNew,
      hasModeArg,
      mode,
      firstArg,
      isCustomStringType: true,
    };
  }

  if (
    target.type === AST_NODE_TYPES.MemberExpression &&
    !target.computed &&
    ctx.coreName(target.object) === "t"
  ) {
    const memberName = ASTUtils.getPropertyName(target);
    if (memberName) {
      return {
        canonical: `t.${memberName}`,
        isNew,
        hasModeArg,
        mode,
        firstArg,
        isCustomStringType: false,
      };
    }
  }

  const coreIdent = ctx.coreName(target);
  if (coreIdent) {
    return {
      canonical: coreIdent,
      isNew,
      hasModeArg,
      mode,
      firstArg,
      isCustomStringType: false,
    };
  }

  if (ASTUtils.isIdentifier(target)) {
    return {
      canonical: target.name,
      isNew,
      hasModeArg,
      mode,
      firstArg,
      isCustomStringType: false,
    };
  }

  if (
    target.type === AST_NODE_TYPES.MemberExpression &&
    !target.computed &&
    ASTUtils.getPropertyName(target) === "VectorType"
  ) {
    return {
      canonical: "VectorType",
      isNew,
      hasModeArg,
      mode,
      firstArg,
      isCustomStringType: false,
    };
  }

  return {
    canonical: typeConfig,
    isNew,
    hasModeArg,
    mode,
    firstArg,
    isCustomStringType: false,
  };
}

/**
 * Resolves the effective decimal hydration mode from constructor options or `runtimeType`.
 * @param spec - Parsed column type specification.
 * @param runtimeType - Optional `runtimeType` property setting.
 * @returns Effective decimal mode string and dynamic indicator.
 */
function resolveEffectiveDecimalMode(
  spec: ColumnTypeSpec,
  runtimeType?: RuntimeTypeSpec,
): { mode: string | null; isDynamic: boolean } {
  if (spec.isNew && spec.hasModeArg) {
    return { mode: spec.mode, isDynamic: spec.mode === null };
  }
  if (runtimeType?.present) {
    return {
      mode: runtimeType.value,
      isDynamic: runtimeType.value === null,
    };
  }
  return { mode: null, isDynamic: false };
}

/**
 * Validates that a `BigIntType` / `t.bigint` column matches the expected TypeScript runtime type.
 * @param spec - Parsed column type specification.
 * @param expectedMode - Expected hydration mode (`string`, `number`, or `bigint`).
 * @param runtimeType - Optional `runtimeType` property setting.
 * @returns True when compatible with `expectedMode`.
 */
function isValidBigIntMode(
  spec: ColumnTypeSpec,
  expectedMode: "string" | "number" | "bigint",
  runtimeType?: RuntimeTypeSpec,
): boolean {
  if (runtimeType?.present) {
    if (runtimeType.value === null) {
      return true;
    }
    const normalized = runtimeType.value.toLowerCase();
    if (["string", "number", "bigint"].includes(normalized)) {
      return normalized === expectedMode;
    }
  }
  if (expectedMode === "bigint") {
    return (
      !spec.isNew ||
      !spec.hasModeArg ||
      spec.mode === null ||
      spec.mode === "bigint"
    );
  }
  return (
    !spec.isNew ||
    spec.mode === expectedMode ||
    (spec.hasModeArg && spec.mode === null)
  );
}

/**
 * Validates that a column type configuration produces a runtime `string`.
 * @param ctx - Entity property context.
 * @param typeConfig - Formatted `type` option text.
 * @param typeNode - AST expression passed to `type`.
 * @param runtimeType - Parsed `runtimeType` option.
 * @returns True when compatible with `string`.
 */
export function isValidStringType(
  ctx: EntityPropertyContext,
  typeConfig: string | null,
  typeNode?: TSESTree.Node,
  runtimeType?: RuntimeTypeSpec,
): boolean {
  const spec = resolveColumnTypeSpec(ctx, typeConfig, typeNode);
  if (!spec.canonical) {
    return false;
  }
  if (spec.isCustomStringType || STRING_COLUMN_TYPES.has(spec.canonical)) {
    return true;
  }

  if (spec.canonical === "t.decimal" || spec.canonical === "DecimalType") {
    // MikroORM DecimalType hydrates via (this.mode ?? this.prop?.runtimeType ?? "string")
    const effective = resolveEffectiveDecimalMode(spec, runtimeType);
    return (
      effective.isDynamic ||
      effective.mode === null ||
      effective.mode === "string"
    );
  }

  if (spec.canonical === "t.bigint" || spec.canonical === "BigIntType") {
    return isValidBigIntMode(spec, "string", runtimeType);
  }

  return false;
}

/**
 * Validates that a column type configuration produces a runtime `number`.
 * @param ctx - Entity property context.
 * @param typeConfig - Formatted `type` option text.
 * @param typeNode - AST expression passed to `type`.
 * @param runtimeType - Parsed `runtimeType` option.
 * @returns True when compatible with `number`.
 */
export function isValidNumberType(
  ctx: EntityPropertyContext,
  typeConfig: string | null,
  typeNode?: TSESTree.Node,
  runtimeType?: RuntimeTypeSpec,
): boolean {
  const spec = resolveColumnTypeSpec(ctx, typeConfig, typeNode);
  if (!spec.canonical) {
    return false;
  }

  if (NUMBER_COLUMN_TYPES.has(spec.canonical)) {
    return true;
  }

  if (spec.canonical === "t.decimal" || spec.canonical === "DecimalType") {
    const effective = resolveEffectiveDecimalMode(spec, runtimeType);
    return (
      effective.isDynamic ||
      effective.mode === null ||
      effective.mode === "number"
    );
  }

  if (spec.canonical === "t.bigint" || spec.canonical === "BigIntType") {
    return isValidBigIntMode(spec, "number", runtimeType);
  }

  return false;
}

/**
 * Validates that a column type configuration produces a runtime `bigint`.
 * @param ctx - Entity property context.
 * @param typeConfig - Formatted `type` option text.
 * @param typeNode - AST expression passed to `type`.
 * @param runtimeType - Parsed `runtimeType` option.
 * @returns True when compatible with `bigint`.
 */
export function isValidBigIntType(
  ctx: EntityPropertyContext,
  typeConfig: string | null,
  typeNode?: TSESTree.Node,
  runtimeType?: RuntimeTypeSpec,
): boolean {
  const spec = resolveColumnTypeSpec(ctx, typeConfig, typeNode);
  if (spec.canonical !== "t.bigint" && spec.canonical !== "BigIntType") {
    return false;
  }
  return isValidBigIntMode(spec, "bigint", runtimeType);
}

/**
 * Checks whether an `ArrayType` converter function return type is compatible with `elementTypeName`.
 * @param ctx - Entity property context.
 * @param converterNode - Converter AST expression passed to `new ArrayType(...)`.
 * @param elementTypeName - Expected element type (`number` or `string`).
 * @returns True when compatible or non-callable.
 */
function isConverterCompatibleWithElement(
  ctx: EntityPropertyContext,
  converterNode: TSESTree.Node,
  elementTypeName: "number" | "string",
): boolean {
  try {
    const tsArg = ctx.parserServices.esTreeNodeToTSNodeMap.get(converterNode);
    const argType = ctx.checker.getTypeAtLocation(tsArg);
    const signatures = ctx.checker.getSignaturesOfType(
      argType,
      ts.SignatureKind.Call,
    );
    if (signatures.length === 0) {
      return true;
    }
    const expectedFlag =
      elementTypeName === "number"
        ? ts.TypeFlags.NumberLike
        : ts.TypeFlags.StringLike;
    const matchesExpectedType = (type: ts.Type): boolean => {
      const parts = unionConstituents(type);
      return (
        parts.length > 0 &&
        parts.every((part) =>
          isTypeFlagSet(
            part,
            ts.TypeFlags.Any | ts.TypeFlags.Unknown | expectedFlag,
          ),
        )
      );
    };
    return signatures.some((signature) =>
      matchesExpectedType(signature.getReturnType()),
    );
  } catch {
    return true;
  }
}

/**
 * Validates that a column type configuration produces an array matching `elementTypeName`.
 * @param ctx - Entity property context.
 * @param elementTypeName - Element scalar type name, if known.
 * @param typeConfig - Formatted `type` option text.
 * @param typeNode - AST expression passed to `type`.
 * @returns True when compatible with the declared array element type.
 */
export function isValidArrayType(
  ctx: EntityPropertyContext,
  elementTypeName: string | null | undefined,
  typeConfig: string | null,
  typeNode?: TSESTree.Node,
): boolean {
  const literalType = resolveStringLiteralValue(ctx, typeNode);
  if (elementTypeName === "number" && literalType === "number[]") {
    return true;
  }
  if (elementTypeName === "string" && literalType === "string[]") {
    return true;
  }
  const spec = resolveColumnTypeSpec(ctx, typeConfig, typeNode);
  if (!spec.canonical) {
    return false;
  }
  if (spec.canonical === "t.json" || spec.canonical === "JsonType") {
    return true;
  }
  if (elementTypeName === "number" && spec.canonical === "VectorType") {
    return true;
  }
  if (spec.canonical === "t.array" || spec.canonical === "ArrayType") {
    if (!spec.isNew) {
      return true;
    }
    if (elementTypeName === "number") {
      return (
        spec.firstArg !== undefined &&
        isConverterCompatibleWithElement(ctx, spec.firstArg, "number")
      );
    }
    if (elementTypeName === "string") {
      return (
        spec.firstArg === undefined ||
        isConverterCompatibleWithElement(ctx, spec.firstArg, "string")
      );
    }
  }
  return false;
}

/**
 * Checks whether a column type configuration matches `t.datetime` / `DateTimeType`.
 * @param ctx - Entity property context.
 * @param typeConfig - Formatted `type` option text.
 * @param typeNode - AST expression passed to `type`.
 * @returns True when matching a datetime column type.
 */
export function isValidDateType(
  ctx: EntityPropertyContext,
  typeConfig: string | null,
  typeNode?: TSESTree.Node,
): boolean {
  const spec = resolveColumnTypeSpec(ctx, typeConfig, typeNode);
  return spec.canonical === "t.datetime" || spec.canonical === "DateTimeType";
}

/**
 * Checks whether a column type configuration matches `t.boolean` / `BooleanType`.
 * @param ctx - Entity property context.
 * @param typeConfig - Formatted `type` option text.
 * @param typeNode - AST expression passed to `type`.
 * @returns True when matching a boolean column type.
 */
export function isValidBooleanType(
  ctx: EntityPropertyContext,
  typeConfig: string | null,
  typeNode?: TSESTree.Node,
): boolean {
  const spec = resolveColumnTypeSpec(ctx, typeConfig, typeNode);
  return spec.canonical === "t.boolean" || spec.canonical === "BooleanType";
}

/**
 * Checks whether a column type configuration matches `t.json` / `JsonType`.
 * @param ctx - Entity property context.
 * @param typeConfig - Formatted `type` option text.
 * @param typeNode - AST expression passed to `type`.
 * @returns True when matching a JSON column type.
 */
export function isValidJsonType(
  ctx: EntityPropertyContext,
  typeConfig: string | null,
  typeNode?: TSESTree.Node,
): boolean {
  const spec = resolveColumnTypeSpec(ctx, typeConfig, typeNode);
  return spec.canonical === "t.json" || spec.canonical === "JsonType";
}

/**
 * Checks whether `currentConfig.type` is an accepted equivalent of `expectedType`.
 * @param ctx - Entity property context.
 * @param info - Normalized TypeScript property metadata.
 * @param currentConfig - Parsed decorator options.
 * @param expectedType - Canonical `t.*` type expected for the property.
 * @returns True when the existing `type` option satisfies the property's TypeScript type.
 */
export function isAlignedColumnType(
  ctx: EntityPropertyContext,
  info: TypeInfo,
  currentConfig: ParsedPropertyDecorator,
  expectedType: string | null,
): boolean {
  if (!expectedType) {
    return (
      !currentConfig.type ||
      isValidJsonType(ctx, currentConfig.type, currentConfig.typeNode)
    );
  }
  if (currentConfig.type === expectedType) {
    return true;
  }
  switch (expectedType) {
    case "t.string":
      return isValidStringType(
        ctx,
        currentConfig.type,
        currentConfig.typeNode,
        currentConfig.runtimeType,
      );
    case "t.float":
    case "t.integer":
      return isValidNumberType(
        ctx,
        currentConfig.type,
        currentConfig.typeNode,
        currentConfig.runtimeType,
      );
    case "t.bigint":
      return isValidBigIntType(
        ctx,
        currentConfig.type,
        currentConfig.typeNode,
        currentConfig.runtimeType,
      );
    case "t.boolean":
      return isValidBooleanType(
        ctx,
        currentConfig.type,
        currentConfig.typeNode,
      );
    case "t.datetime":
      return isValidDateType(ctx, currentConfig.type, currentConfig.typeNode);
    case "t.array":
      return isValidArrayType(
        ctx,
        info.arrayElementTypeName,
        currentConfig.type,
        currentConfig.typeNode,
      );
    case "t.json":
      return isValidJsonType(ctx, currentConfig.type, currentConfig.typeNode);
    default:
      return false;
  }
}
