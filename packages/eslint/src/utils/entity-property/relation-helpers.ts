import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import type { RuleFix, RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import { isTypeFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import { promoteTypeImportFixes } from "../import-fixes.js";
import { isTypeOnlyImportReference } from "../imports.js";
import { hasSpreadArgumentOrOption } from "./decorator-helpers.js";
import { hasResolvedNullishType } from "./json-and-ts-inference.js";
import {
  type CallDecorator,
  type EntityPropertyContext,
  isNullishTypeNode,
  isStaticUndefined,
} from "./shared.js";

const RELATION_WRAPPER_TYPES = new Set([
  "LazyRef",
  "Opt",
  "Ref",
  "Reference",
  "Rel",
  "ScalarRef",
  "ScalarReference",
]);

/**
 * Resolves the TypeScript nullability of a to-one relation property.
 * @param ctx - Entity property context.
 * @param property - Class property AST node.
 * @returns Boolean nullability, or null when indeterminate (e.g. `never` / `any` / unannotated).
 */
export function resolveRelationNullability(
  ctx: EntityPropertyContext,
  property: TSESTree.PropertyDefinition,
): boolean | null {
  let isNullable = property.optional;
  if (
    property.value?.type === AST_NODE_TYPES.Literal &&
    property.value.value === null
  ) {
    isNullable = true;
  }

  let baseTypeNode: TSESTree.TypeNode | null =
    property.typeAnnotation?.type === AST_NODE_TYPES.TSTypeAnnotation
      ? property.typeAnnotation.typeAnnotation
      : null;

  if (!baseTypeNode) {
    return isNullable ? true : null;
  }

  while (baseTypeNode) {
    if (baseTypeNode.type === AST_NODE_TYPES.TSUnionType) {
      if (baseTypeNode.types.some(isNullishTypeNode)) {
        isNullable = true;
      }
      const nonNullish: TSESTree.TypeNode[] = baseTypeNode.types.filter(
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
      RELATION_WRAPPER_TYPES.has(ctx.coreName(baseTypeNode.typeName) ?? "")
    ) {
      const inner: TSESTree.TypeNode | null =
        baseTypeNode.typeArguments?.params[0] ?? null;
      if (!inner || inner === baseTypeNode) {
        break;
      }
      baseTypeNode = inner;
      continue;
    }
    break;
  }

  if (
    !isNullable &&
    baseTypeNode &&
    hasResolvedNullishType(ctx, baseTypeNode)
  ) {
    isNullable = true;
  }

  if (!isNullable && baseTypeNode) {
    const tsNode = ctx.parserServices.esTreeNodeToTSNodeMap.get(baseTypeNode);
    const resolved = ts.isTypeNode(tsNode)
      ? ctx.checker.getTypeFromTypeNode(tsNode)
      : ctx.checker.getTypeAtLocation(tsNode);
    const nonNull = ctx.checker.getNonNullableType(resolved);
    if (
      isTypeFlagSet(
        nonNull,
        ts.TypeFlags.Any |
          ts.TypeFlags.Unknown |
          ts.TypeFlags.Never |
          ts.TypeFlags.Void,
      )
    ) {
      return null;
    }
  }

  return isNullable;
}

/**
 * Determines whether a to-one relation call configures an inverse `@OneToOne` (`!prop.owner`),
 * where MikroORM defaults `nullable` to `true` when omitted.
 * @param ctx - Entity property context.
 * @param call - Decorator call expression.
 * @param decoratorName - Canonical decorator name.
 * @param optionsObj - Optional trailing options object expression.
 * @returns True for inverse `OneToOne`, false for owning/ManyToOne, or `"indeterminate"`.
 */
function detectInverseOneToOne(
  ctx: EntityPropertyContext,
  call: TSESTree.CallExpression,
  decoratorName: string,
  optionsObj: TSESTree.ObjectExpression | null,
): boolean | "indeterminate" {
  if (decoratorName !== "OneToOne") {
    return false;
  }
  const findProp = (name: string): TSESTree.Property | undefined => {
    const found = optionsObj?.properties.findLast(
      (prop) =>
        prop.type === AST_NODE_TYPES.Property &&
        ASTUtils.getPropertyName(prop, ctx.source.getScope(prop)) === name,
    );
    return found?.type === AST_NODE_TYPES.Property ? found : undefined;
  };
  const ownerProp = findProp("owner");
  if (ownerProp && !isStaticUndefined(ctx, ownerProp.value)) {
    if (
      ownerProp.value.type === AST_NODE_TYPES.Literal &&
      typeof ownerProp.value.value === "boolean"
    ) {
      return !ownerProp.value.value;
    }
    return "indeterminate";
  }
  const inversedByProp = findProp("inversedBy");
  if (inversedByProp && !isStaticUndefined(ctx, inversedByProp.value)) {
    return false;
  }
  const hasPositionalMappedBy =
    call.arguments.length >= 2 && call.arguments[1] !== optionsObj;
  const mappedByProp = findProp("mappedBy");
  const hasOptionMappedBy =
    mappedByProp !== undefined && !isStaticUndefined(ctx, mappedByProp.value);
  return hasPositionalMappedBy || hasOptionMappedBy;
}

/**
 * Evaluates a to-one relation decorator (`@ManyToOne`, `@OneToOne`, `@*ManyToOne`) for `nullable` alignment.
 * @param ctx - Entity property context.
 * @param property - Class property AST node.
 * @param decorator - Active to-one call decorator node.
 * @param decoratorName - Canonical decorator name.
 * @returns Null when aligned, or `{ fix }` edits aligning `nullable` and runtime import kind.
 */
export function evaluateToOneRelationDecorator(
  ctx: EntityPropertyContext,
  property: TSESTree.PropertyDefinition,
  decorator: CallDecorator,
  decoratorName: string,
): { fix: (fixer: RuleFixer) => RuleFix[] } | null {
  const { source } = ctx;
  const call = decorator.expression;
  const calleeTypeOnly = isTypeOnlyImportReference(source, call.callee);
  const isNullable = resolveRelationNullability(ctx, property);

  if (isNullable === null || hasSpreadArgumentOrOption(call)) {
    return calleeTypeOnly
      ? { fix: (fixer) => promoteTypeImportFixes(fixer, source, [call.callee]) }
      : null;
  }

  const lastArg = call.arguments.at(-1);
  const optionsObj =
    lastArg?.type === AST_NODE_TYPES.ObjectExpression ? lastArg : null;
  const inverseState = detectInverseOneToOne(
    ctx,
    call,
    decoratorName,
    optionsObj,
  );
  if (inverseState === "indeterminate") {
    return calleeTypeOnly
      ? { fix: (fixer) => promoteTypeImportFixes(fixer, source, [call.callee]) }
      : null;
  }
  const defaultNullableWhenOmitted = inverseState;

  if (optionsObj) {
    const optionName = (prop: TSESTree.ObjectLiteralElement) =>
      prop.type === AST_NODE_TYPES.Property
        ? ASTUtils.getPropertyName(prop, source.getScope(prop))
        : null;
    const nullableProp = optionsObj.properties.findLast(
      (prop) => optionName(prop) === "nullable",
    );
    const nullableValue =
      nullableProp?.type === AST_NODE_TYPES.Property &&
      nullableProp.value.type === AST_NODE_TYPES.Literal
        ? nullableProp.value.value
        : undefined;
    const nullableAligned = defaultNullableWhenOmitted
      ? isNullable
        ? nullableProp === undefined || nullableValue === true
        : nullableValue === false
      : isNullable
        ? nullableValue === true
        : nullableProp === undefined;

    if (nullableAligned && !calleeTypeOnly) {
      return null;
    }

    return {
      fix: (fixer) => {
        const fixes: RuleFix[] = calleeTypeOnly
          ? promoteTypeImportFixes(fixer, source, [call.callee])
          : [];
        if (!nullableAligned) {
          const kept = optionsObj.properties
            .filter((prop) => optionName(prop) !== "nullable")
            .map((prop) => source.getText(prop));
          if (defaultNullableWhenOmitted) {
            if (!isNullable) {
              kept.push("nullable: false");
            }
          } else if (isNullable) {
            kept.push("nullable: true");
          }
          if (kept.length === 0) {
            if (call.arguments.length === 1) {
              fixes.push(
                fixer.replaceText(call, `${source.getText(call.callee)}()`),
              );
            } else {
              const commaToken = source.getTokenBefore(
                optionsObj,
                (token) => token.value === ",",
              );
              if (commaToken) {
                fixes.push(
                  fixer.removeRange([commaToken.range[0], optionsObj.range[1]]),
                );
              }
            }
          } else {
            fixes.push(fixer.replaceText(optionsObj, `{ ${kept.join(", ")} }`));
          }
        }
        return fixes;
      },
    };
  }

  const isPositional = call.arguments.every(
    (arg, index) =>
      arg.type === AST_NODE_TYPES.ArrowFunctionExpression ||
      arg.type === AST_NODE_TYPES.FunctionExpression ||
      (decoratorName === "OneToOne" &&
        index === 1 &&
        arg.type === AST_NODE_TYPES.Literal &&
        typeof arg.value === "string"),
  );

  const requiredExplicitValue = defaultNullableWhenOmitted
    ? isNullable
      ? null
      : "false"
    : isNullable
      ? "true"
      : null;

  if (!isPositional || requiredExplicitValue === null) {
    return calleeTypeOnly
      ? { fix: (fixer) => promoteTypeImportFixes(fixer, source, [call.callee]) }
      : null;
  }

  return {
    fix: (fixer) => {
      const fixes: RuleFix[] = calleeTypeOnly
        ? promoteTypeImportFixes(fixer, source, [call.callee])
        : [];
      const optionLiteral = `{ nullable: ${requiredExplicitValue} }`;
      if (call.arguments.length === 0) {
        fixes.push(
          fixer.replaceText(
            call,
            `${source.getText(call.callee)}(${optionLiteral})`,
          ),
        );
      } else {
        const tokenBeforeCloseParen = source.getLastToken(call, { skip: 1 });
        if (tokenBeforeCloseParen) {
          fixes.push(
            fixer.insertTextAfter(
              tokenBeforeCloseParen,
              tokenBeforeCloseParen.value === ","
                ? ` ${optionLiteral}`
                : `, ${optionLiteral}`,
            ),
          );
        }
      }
      return fixes;
    },
  };
}
