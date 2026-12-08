import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import type { RuleFix, RuleFixer } from "@typescript-eslint/utils/ts-eslint";

import { ensureNamedImportFixes } from "../../utils/import-fixes.js";
import {
  getImportedName,
  hasNamedImport,
  isTypeOnlyImportReference,
} from "../../utils/imports.js";
import { matchesGraphqlReturnType } from "./return-type-matcher.js";
import {
  type ExpectedNullableOption,
  GRAPHQL_MODULES,
  type GraphqlFieldContext,
  JSON_MODULE,
  scalarModules,
  type TypeInfo,
  unwrapTypeAssertions,
} from "./shared.js";

/**
 * Ensures required GraphQL decorator and scalar imports exist in the file.
 * @param ctx - GraphQL field context.
 * @param fixer - ESLint `RuleFixer`.
 * @param info - Normalized TypeScript property metadata.
 * @param includeField - Whether to ensure `Field` is imported.
 * @returns Array of import `RuleFix` edits.
 */
function ensureImports(
  ctx: GraphqlFieldContext,
  fixer: RuleFixer,
  info: TypeInfo,
  includeField = true,
): RuleFix[] {
  const expected =
    info.isCustomType || info.scalarExpression ? "" : (info.typeName ?? "");
  const names = [
    ...(includeField ? ["Field"] : []),
    ...(["Int", "Float", "ID"].includes(expected) ? [expected] : []),
  ];
  const fixes = ensureNamedImportFixes(
    fixer,
    ctx.source,
    GRAPHQL_MODULES,
    names,
    true,
    ctx.importLocation,
    ctx.filename,
  );
  if (expected === "GraphQLJSONObject") {
    fixes.push(
      ...ensureNamedImportFixes(
        fixer,
        ctx.source,
        JSON_MODULE,
        [expected],
        true,
        ctx.importLocation,
        ctx.filename,
      ),
    );
  }
  return fixes;
}

/**
 * Computes the expected `@Field` `nullable` option from normalized property metadata.
 * @param info - Normalized TypeScript property metadata.
 * @returns Expected `nullable` option (`true`, `"items"`, `"itemsAndList"`, or null).
 */
export function getExpectedNullableOption(
  info: TypeInfo,
): ExpectedNullableOption {
  const isGraphqlList = info.isArray && !info.isWholeValueScalar;
  if (isGraphqlList && info.isItemsNullable) {
    return info.isNullable ? "itemsAndList" : "items";
  }
  return info.isNullable ? true : null;
}

/**
 * Formats an expected `nullable` option entry for a `@Field` options object.
 * @param option - Normalized expected `nullable` option.
 * @returns Formatted option string, or null when non-nullable.
 */
function formatNullableOption(option: ExpectedNullableOption): string | null {
  if (option === true) {
    return "nullable: true";
  }
  if (option !== null) {
    return `nullable: "${option}"`;
  }
  return null;
}

/**
 * Wraps a GraphQL type expression string in nested list brackets for the given depth.
 * @param typeName - Inner GraphQL type expression.
 * @param depth - Array nesting depth.
 * @returns Bracket-wrapped GraphQL list expression.
 */
export function wrapGraphqlList(typeName: string, depth: number): string {
  return `${"[".repeat(depth)}${typeName}${"]".repeat(depth)}`;
}

/**
 * Extracts the options argument node from a `@Field(...)` call expression.
 * @param callExpr - `@Field(...)` call expression.
 * @returns Options argument AST node, or null.
 */
function getRawOptionsArg(
  callExpr: TSESTree.CallExpression,
): TSESTree.CallExpressionArgument | null {
  if (callExpr.arguments.length === 0) {
    return null;
  }
  const first = callExpr.arguments[0];
  if (
    first.type === AST_NODE_TYPES.ArrowFunctionExpression ||
    first.type === AST_NODE_TYPES.FunctionExpression
  ) {
    return callExpr.arguments[1] ?? null;
  }
  return first;
}

/**
 * Checks whether a `@Field(...)` call has extra arguments or non-object options preventing autofix.
 * @param callExpr - `@Field(...)` call expression.
 * @returns True when autofixing options would be unsafe.
 */
export function hasUnautofixableOptionsArg(
  callExpr: TSESTree.CallExpression,
): boolean {
  if (callExpr.arguments.length > 2) {
    return true;
  }
  const rawOptions = getRawOptionsArg(callExpr);
  return (
    rawOptions !== null && rawOptions.type !== AST_NODE_TYPES.ObjectExpression
  );
}

/**
 * Parses the `nullable` option configured in an existing `@Field(...)` call.
 * @param ctx - GraphQL field context.
 * @param callExpr - `@Field(...)` call expression.
 * @returns Normalized `nullable` option value, `"invalid"`, or null.
 */
export function parseNullableOption(
  ctx: GraphqlFieldContext,
  callExpr: TSESTree.CallExpression,
): ExpectedNullableOption | "invalid" {
  const rawOptions = getRawOptionsArg(callExpr);
  if (rawOptions?.type !== AST_NODE_TYPES.ObjectExpression) {
    return null;
  }
  const prop = rawOptions.properties.findLast(
    (item) =>
      item.type === AST_NODE_TYPES.Property &&
      ASTUtils.getPropertyName(item, ctx.source.getScope(item)) === "nullable",
  );
  if (prop?.type !== AST_NODE_TYPES.Property) {
    return null;
  }
  if (prop.value.type === AST_NODE_TYPES.Literal) {
    if (prop.value.value === false) {
      return null;
    }
    if (
      prop.value.value === true ||
      prop.value.value === "items" ||
      prop.value.value === "itemsAndList"
    ) {
      return prop.value.value;
    }
  }
  return "invalid";
}

/**
 * Generates autofixes inserting a new `@Field(...)` decorator before `property`.
 * @param ctx - GraphQL field context.
 * @param fixer - ESLint `RuleFixer`.
 * @param property - Class property AST node.
 * @param info - Normalized property type metadata.
 * @returns Array of `RuleFix` edits.
 */
export function addFieldDecorator(
  ctx: GraphqlFieldContext,
  fixer: RuleFixer,
  property: TSESTree.PropertyDefinition,
  info: TypeInfo,
): RuleFix[] {
  const typeName = ctx.typeBinding(info);
  const listDepth = info.isArray ? (info.arrayDepth ?? 1) : 0;
  const typeExpr =
    listDepth > 0 && !info.isWholeValueScalar
      ? `() => ${wrapGraphqlList(typeName, listDepth)}`
      : `() => ${typeName}`;
  const formattedNullable = formatNullableOption(
    getExpectedNullableOption(info),
  );
  const optionsExpr = formattedNullable ? `, { ${formattedNullable} }` : "";
  const newDecoratorText = `@${ctx.fieldBinding()}(${typeExpr}${optionsExpr})`;

  return [
    ...ensureImports(ctx, fixer, info),
    fixer.insertTextBefore(property, `${newDecoratorText}\n  `),
  ];
}

/**
 * Generates autofixes rewriting an existing `@Field(...)` decorator to align with `info`.
 * @param ctx - GraphQL field context.
 * @param fixer - ESLint `RuleFixer`.
 * @param fieldDecorator - Existing `@Field` decorator node.
 * @param info - Normalized property type metadata.
 * @returns Array of `RuleFix` edits.
 */
export function fixWithTypeInfo(
  ctx: GraphqlFieldContext,
  fixer: RuleFixer,
  fieldDecorator: TSESTree.Decorator,
  info: TypeInfo,
): RuleFix[] {
  const typeName = ctx.typeBinding(info);
  const listDepth = info.isArray ? (info.arrayDepth ?? 1) : 0;
  const typeExpr =
    listDepth > 0 && !info.isWholeValueScalar
      ? `() => ${wrapGraphqlList(typeName, listDepth)}`
      : `() => ${typeName}`;
  const expectedNullableText = formatNullableOption(
    getExpectedNullableOption(info),
  );

  const callExpr = fieldDecorator.expression;
  const existingOptions: string[] = [];

  let optionsArg: TSESTree.ObjectExpression | null = null;
  if (callExpr.type === AST_NODE_TYPES.CallExpression) {
    const rawOptions = getRawOptionsArg(callExpr);
    if (rawOptions?.type === AST_NODE_TYPES.ObjectExpression) {
      optionsArg = rawOptions;
    }
  }

  let hasNullableProperty = false;
  let hasSpread = false;
  if (optionsArg) {
    for (const prop of optionsArg.properties) {
      if (prop.type === AST_NODE_TYPES.SpreadElement) {
        hasSpread = true;
        existingOptions.push(ctx.source.getText(prop));
        continue;
      }
      if (
        ASTUtils.getPropertyName(prop, ctx.source.getScope(prop)) === "nullable"
      ) {
        hasNullableProperty = true;
        if (expectedNullableText) {
          existingOptions.push(expectedNullableText);
        }
      } else {
        existingOptions.push(ctx.source.getText(prop));
      }
    }
  }

  if (expectedNullableText && !hasNullableProperty) {
    if (hasSpread) {
      existingOptions.push(expectedNullableText);
    } else {
      existingOptions.unshift(expectedNullableText);
    }
  }

  const optionsExpr =
    existingOptions.length > 0 ? `, { ${existingOptions.join(", ")} }` : "";
  const existingField =
    callExpr.type === AST_NODE_TYPES.CallExpression &&
    ctx.hasResolvedBinding(callExpr.callee) &&
    !isTypeOnlyImportReference(ctx.source, callExpr.callee)
      ? ctx.source.getText(callExpr.callee)
      : null;
  const newDecoratorText = `@${existingField ?? ctx.fieldBinding()}(${typeExpr}${optionsExpr})`;

  return [
    ...ensureImports(ctx, fixer, info, existingField === null),
    fixer.replaceText(fieldDecorator, newDecoratorText),
  ];
}

/**
 * Checks whether a class declaration carries `@ObjectType`, `@InputType`, or `@ArgsType`.
 * @param ctx - GraphQL field context.
 * @param node - Class declaration AST node.
 * @returns True when `node` is a GraphQL schema model class.
 */
export function isGraphqlModelClass(
  ctx: GraphqlFieldContext,
  node: TSESTree.ClassDeclaration,
): boolean {
  return node.decorators.some(
    (decorator) =>
      decorator.expression.type === AST_NODE_TYPES.CallExpression &&
      ["ObjectType", "InputType", "ArgsType"].includes(
        ctx.decoratorName(decorator.expression.callee) ?? "",
      ),
  );
}

/**
 * Evaluates whether an existing `@Field(...)` decorator matches `typeInfo` and checks type-only imports.
 * @param ctx - GraphQL field context.
 * @param callExpr - Existing `@Field(...)` call expression.
 * @param typeInfo - Normalized property type metadata (mutated with resolved scalar/expression info).
 * @returns Match status, semantic-match flag, and extracted scalar AST reference.
 */
export function evaluateExistingFieldDecorator(
  ctx: GraphqlFieldContext,
  callExpr: TSESTree.CallExpression,
  typeInfo: TypeInfo,
): {
  needReport: boolean;
  isSemanticMatch: boolean;
  scalarReference: TSESTree.Node | null;
  hasTypeOnlyScalarOrField: boolean;
} {
  let needReport = true;
  let scalarReference: TSESTree.Node | null = null;
  let isSemanticMatch = false;
  const { source } = ctx;

  if (
    callExpr.arguments.length > 0 &&
    callExpr.arguments[0].type === AST_NODE_TYPES.ArrowFunctionExpression
  ) {
    const firstArg = callExpr.arguments[0];
    const calleeText = source.getText(firstArg.body);
    const expectedArrayDepth = typeInfo.isArray
      ? (typeInfo.arrayDepth ?? 1)
      : 0;
    const expectedTypeText =
      expectedArrayDepth > 0
        ? wrapGraphqlList(ctx.typeBinding(typeInfo), expectedArrayDepth)
        : ctx.typeBinding(typeInfo);

    const effectiveScalarName =
      typeInfo.compatibleScalar ??
      (typeInfo.isCustomType ? null : typeInfo.typeName);
    const isNumberType = effectiveScalarName === "Float";
    let bodyArrayDepth = 0;
    let unwrappedBody: TSESTree.Node | null = firstArg.body;
    while (unwrappedBody?.type === AST_NODE_TYPES.ArrayExpression) {
      if (unwrappedBody.elements.length !== 1) {
        unwrappedBody = null;
        break;
      }
      bodyArrayDepth += 1;
      unwrappedBody = unwrappedBody.elements[0];
    }
    const scalarNode = unwrappedBody;
    const depthMatches = expectedArrayDepth === bodyArrayDepth;
    scalarReference = scalarNode ? unwrapTypeAssertions(scalarNode) : null;
    const explicitScalar = scalarNode
      ? getImportedName(
          source,
          scalarModules(effectiveScalarName ?? typeInfo.typeName ?? ""),
          scalarNode,
          ctx.filename,
        )
      : null;
    const isValidNumberType =
      isNumberType &&
      !!explicitScalar &&
      ["Int", "Float"].includes(explicitScalar) &&
      depthMatches;
    if (isValidNumberType) {
      typeInfo.typeName = explicitScalar;
      typeInfo.isCustomType = false;
      typeInfo.unautofixableCustomType = false;
    }
    const compatiblePrimitive =
      typeInfo.compatibleScalar === "String" ||
      typeInfo.compatibleScalar === "Boolean"
        ? typeInfo.compatibleScalar
        : null;
    const isValidCompatiblePrimitive =
      compatiblePrimitive !== null &&
      scalarNode?.type === AST_NODE_TYPES.Identifier &&
      scalarNode.name === compatiblePrimitive &&
      !ctx.hasDeclaredBinding(scalarNode) &&
      depthMatches;
    if (compatiblePrimitive !== null && isValidCompatiblePrimitive) {
      typeInfo.typeName = compatiblePrimitive;
      typeInfo.isCustomType = false;
      typeInfo.unautofixableCustomType = false;
    }
    const isValidScalar =
      !typeInfo.isCustomType &&
      !!explicitScalar &&
      ["Int", "Float", "ID", "GraphQLJSONObject"].includes(explicitScalar) &&
      explicitScalar === typeInfo.typeName &&
      depthMatches;
    if (
      isValidScalar &&
      scalarNode &&
      ctx.hasResolvedBinding(scalarNode) &&
      !isTypeOnlyImportReference(source, scalarNode)
    ) {
      typeInfo.scalarExpression = source.getText(scalarNode);
    }

    let typeMatches =
      !typeInfo.unautofixableCustomType &&
      (calleeText === expectedTypeText ||
        isValidNumberType ||
        isValidCompatiblePrimitive ||
        isValidScalar);

    const formatScalarExpression = (node: TSESTree.Node) =>
      node.type === AST_NODE_TYPES.SequenceExpression
        ? `(${source.getText(node)})`
        : source.getText(node);
    const isIdField = !typeInfo.isCustomType && typeInfo.typeName === "ID";
    if (
      !typeMatches &&
      scalarNode &&
      (typeInfo.targetTypeNode || typeInfo.resolvedTargetTsType) &&
      depthMatches &&
      matchesGraphqlReturnType(
        ctx,
        scalarNode,
        typeInfo.targetTypeNode,
        isIdField,
        typeInfo.resolvedTargetTsType,
        typeInfo.resolvedRawItemTsType,
      )
    ) {
      typeMatches = true;
      isSemanticMatch = true;
      typeInfo.scalarExpression = formatScalarExpression(scalarNode);
    } else if (
      !typeMatches &&
      scalarNode &&
      bodyArrayDepth === 0 &&
      typeInfo.isArray &&
      typeInfo.fullTypeNode &&
      matchesGraphqlReturnType(ctx, scalarNode, typeInfo.fullTypeNode, true)
    ) {
      typeMatches = true;
      isSemanticMatch = true;
      typeInfo.isWholeValueScalar = true;
      typeInfo.scalarExpression = formatScalarExpression(scalarNode);
    }

    const currentNullable = parseNullableOption(ctx, callExpr);
    const expectedNullable = getExpectedNullableOption(typeInfo);
    if (typeMatches && currentNullable === expectedNullable) {
      needReport = false;
    }
  }

  let hasTypeOnlyScalarOrField = false;
  if (!needReport) {
    const modules = scalarModules(typeInfo.typeName ?? "");
    const typeOnlyScalar =
      !isSemanticMatch &&
      ((scalarReference !== null &&
        isTypeOnlyImportReference(source, scalarReference)) ||
        (!typeInfo.isCustomType &&
          hasNamedImport(
            source,
            modules,
            typeInfo.typeName ?? "",
            false,
            ctx.importLocation,
            ctx.filename,
          ) &&
          !hasNamedImport(
            source,
            modules,
            typeInfo.typeName ?? "",
            true,
            ctx.importLocation,
            ctx.filename,
          )));
    const typeOnlyField =
      isTypeOnlyImportReference(source, callExpr.callee) ||
      (hasNamedImport(
        source,
        GRAPHQL_MODULES,
        "Field",
        false,
        ctx.importLocation,
        ctx.filename,
      ) &&
        !hasNamedImport(
          source,
          GRAPHQL_MODULES,
          "Field",
          true,
          ctx.importLocation,
          ctx.filename,
        ));
    hasTypeOnlyScalarOrField = typeOnlyScalar || typeOnlyField;
  }

  return {
    needReport,
    isSemanticMatch,
    scalarReference,
    hasTypeOnlyScalarOrField,
  };
}
