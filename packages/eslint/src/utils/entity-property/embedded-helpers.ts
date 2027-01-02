import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import type { RuleFix, RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import * as ts from "typescript";

import { promoteTypeImportFixes } from "../import-fixes.js";
import { isTypeOnlyImportReference } from "../imports.js";
import { parsePropertyDecorator } from "./decorator-helpers.js";
import {
  type EmbeddedTargetClass,
  type EmbeddedTypeInfo,
  extractEmbeddedTypeInfo,
  isEmbeddableDecoratedSymbol,
  resolveTargetSymbol,
} from "./embedded-type-info.js";
import {
  type CallDecorator,
  DECORATORS_MODULE,
  type EntityPropertyContext,
  isObjectProperty,
  type ObjectLiteralProperty,
} from "./shared.js";

export {
  type EmbeddedTargetClass,
  type EmbeddedTypeInfo,
  extractEmbeddedTypeInfo,
};

/**
 * Formats a synthesized entity thunk (`() => Target` or `() => [A, B]`).
 * @param targets - Non-empty resolved `@Embeddable` targets.
 * @returns Thunk expression text.
 */
function formatTargetThunk(targets: readonly EmbeddedTargetClass[]): string {
  return targets.length === 1
    ? `() => ${targets[0].text}`
    : `() => [${targets.map((target) => target.text).join(", ")}]`;
}

/**
 * Extracts positional/object expression arguments when free of spread syntax and within arity 2.
 * @param call - Decorator call expression.
 * @returns Non-spread argument expressions, or null when unsupported.
 */
function getExpressionArgs(
  call: TSESTree.CallExpression,
): TSESTree.Expression[] | null {
  if (call.arguments.length > 2) {
    return null;
  }
  const args: TSESTree.Expression[] = [];
  for (const arg of call.arguments) {
    if (
      arg.type === AST_NODE_TYPES.SpreadElement ||
      (arg.type === AST_NODE_TYPES.ObjectExpression &&
        arg.properties.some((opt) => opt.type === AST_NODE_TYPES.SpreadElement))
    ) {
      return null;
    }
    args.push(arg);
  }
  return args;
}

/**
 * Formats an `@Embedded(...)` decorator invocation string.
 * @param ctx - Entity property context.
 * @param entityThunk - Entity thunk expression text.
 * @param info - Extracted embedded type metadata.
 * @param otherProps - Preserved non-managed option entries.
 * @param style - Positional thunk or options-object call style.
 * @returns Formatted `@Embedded(...)` decorator string.
 */
export function buildEmbeddedDecorator(
  ctx: EntityPropertyContext,
  entityThunk: string,
  info: Pick<EmbeddedTypeInfo, "isArray" | "isNullable">,
  otherProps: string[] = [],
  style: "positional" | "object" = "positional",
): string {
  const binding = ctx.decoratorBinding("Embedded");
  const managed: string[] = [...otherProps];
  if (info.isArray) {
    managed.push("array: true");
  }
  if (info.isNullable) {
    managed.push("nullable: true");
  }
  if (style === "object") {
    const entries = [`entity: ${entityThunk}`, ...managed];
    return `@${binding}({ ${entries.join(", ")} })`;
  }
  if (managed.length === 0) {
    return `@${binding}(${entityThunk})`;
  }
  return `@${binding}(${entityThunk}, { ${managed.join(", ")} })`;
}

/**
 * Builds `RuleFix` edits promoting any type-only target class imports used in `@Embedded(...)`.
 * @param ctx - Entity property context.
 * @param fixer - ESLint `RuleFixer`.
 * @param references - Referenced target AST nodes.
 * @returns Array of import-promotion fixes.
 */
export function promoteEmbeddedTargetImports(
  ctx: EntityPropertyContext,
  fixer: RuleFixer,
  references: readonly (TSESTree.Node | undefined)[],
): RuleFix[] {
  const typeOnly = references.filter(
    (ref): ref is TSESTree.Node =>
      ref !== undefined && isTypeOnlyImportReference(ctx.source, ref),
  );
  return typeOnly.length > 0
    ? promoteTypeImportFixes(fixer, ctx.source, typeOnly)
    : [];
}

/**
 * Extracts returned target class expression(s) from a `() => Target` or `() => [A, B]` thunk.
 * @param node - Entity option expression AST node.
 * @returns Extracted target expressions and array-thunk flag, or null when dynamic/unrecognized.
 */
function parseEntityThunkTargets(node: TSESTree.Expression): {
  expressions: TSESTree.Expression[];
  isArrayThunk: boolean;
} | null {
  if (
    node.type !== AST_NODE_TYPES.ArrowFunctionExpression ||
    node.body.type === AST_NODE_TYPES.BlockStatement
  ) {
    return null;
  }
  const { body } = node;
  if (body.type === AST_NODE_TYPES.ArrayExpression) {
    const expressions: TSESTree.Expression[] = [];
    for (const elem of body.elements) {
      if (!elem || elem.type === AST_NODE_TYPES.SpreadElement) {
        return null;
      }
      expressions.push(elem);
    }
    return { expressions, isArrayThunk: true };
  }
  if (
    ASTUtils.isIdentifier(body) ||
    body.type === AST_NODE_TYPES.MemberExpression
  ) {
    return { expressions: [body], isArrayThunk: false };
  }
  return null;
}

/**
 * Checks whether a concrete `@Embeddable` class symbol is assignable to an undecorated base/interface type.
 * @param ctx - Entity property context.
 * @param actualSym - Resolved class symbol from the existing `@Embedded(() => Actual)` thunk.
 * @param expectedType - Resolved TypeScript element/property type.
 * @returns True when `actualSym` is `@Embeddable` and assignable to `expectedType`.
 */
function isCompatibleConcreteEmbeddableTarget(
  ctx: EntityPropertyContext,
  actualSym: ts.Symbol | undefined,
  expectedType: ts.Type | undefined,
): boolean {
  if (
    !actualSym ||
    !expectedType ||
    !isEmbeddableDecoratedSymbol(ctx, actualSym)
  ) {
    return false;
  }
  const actualInstanceType = ctx.checker.getDeclaredTypeOfSymbol(actualSym);
  return ctx.checker.isTypeAssignableTo(actualInstanceType, expectedType);
}

/**
 * Evaluates an existing `@Embedded(...)` decorator against `info` and returns a fix plan when misaligned.
 * @param ctx - Entity property context.
 * @param decorator - `@Embedded(...)` call decorator node.
 * @param info - Extracted embedded type metadata, or null.
 * @returns Null when aligned, or `{ fix }` (fix is undefined when unautofixable).
 */
export function evaluateEmbeddedDecorator(
  ctx: EntityPropertyContext,
  decorator: CallDecorator,
  info: EmbeddedTypeInfo | null,
): { fix?: (fixer: RuleFixer) => RuleFix[] } | null {
  const { source } = ctx;
  const args = info ? getExpressionArgs(decorator.expression) : null;
  if (!info || !args) {
    return null;
  }

  let existingEntityNode: TSESTree.Expression | null = null;
  let optionsObj: TSESTree.ObjectExpression | null = null;
  let style: "positional" | "object" = "positional";
  let hasDynamicOptionsVar = false;

  if (args.length === 1) {
    const [first] = args;
    if (first.type === AST_NODE_TYPES.ObjectExpression) {
      optionsObj = first;
      const entityProp = first.properties
        .filter(isObjectProperty)
        .findLast(
          (prop) =>
            ASTUtils.getPropertyName(prop, source.getScope(prop)) === "entity",
        );
      if (entityProp) {
        existingEntityNode = entityProp.value;
        style = "object";
      }
    } else {
      existingEntityNode = first;
    }
  } else if (args.length === 2) {
    const [first, second] = args;
    existingEntityNode = first;
    if (second.type === AST_NODE_TYPES.ObjectExpression) {
      optionsObj = second;
    } else {
      hasDynamicOptionsVar = true;
    }
  }

  const expectedThunk = info.canSynthesizeTargetThunk
    ? formatTargetThunk(info.targets)
    : null;
  let entityAligned = false;
  let finalEntityThunk = expectedThunk;
  let existingTargetRefs: TSESTree.Expression[] = [];

  if (existingEntityNode) {
    const parsedThunk = parseEntityThunkTargets(existingEntityNode);
    if (!parsedThunk || info.targets.length === 0) {
      entityAligned = true;
      finalEntityThunk = source.getText(existingEntityNode);
      existingTargetRefs = parsedThunk?.expressions ?? [];
    } else {
      existingTargetRefs = parsedThunk.expressions;
      if (
        info.targets.length === 1 &&
        !parsedThunk.isArrayThunk &&
        parsedThunk.expressions.length === 1
      ) {
        const expected = info.targets[0];
        const actualSym = resolveTargetSymbol(ctx, parsedThunk.expressions[0]);
        const matchesExact = expected.symbol === actualSym;
        const matchesConcreteSubclass =
          !expected.isEmbeddableClass &&
          isCompatibleConcreteEmbeddableTarget(
            ctx,
            actualSym,
            info.elementTsType,
          );
        if (matchesExact || matchesConcreteSubclass) {
          entityAligned = true;
          finalEntityThunk = source.getText(existingEntityNode);
        }
      } else if (
        info.targets.length > 1 &&
        parsedThunk.isArrayThunk &&
        parsedThunk.expressions.length === info.targets.length
      ) {
        const matchesAll = info.targets.every((expected) =>
          parsedThunk.expressions.some(
            (actual) => resolveTargetSymbol(ctx, actual) === expected.symbol,
          ),
        );
        if (matchesAll) {
          entityAligned = true;
          finalEntityThunk = source.getText(existingEntityNode);
        }
      }
    }
  }

  const existingTargetsTypeOnly =
    entityAligned &&
    existingTargetRefs.some((ref) => isTypeOnlyImportReference(source, ref));
  const targetRefsToPromote = entityAligned
    ? existingTargetRefs
    : info.targets.map((target) => target.reference);

  if (hasDynamicOptionsVar) {
    if (entityAligned && !existingTargetsTypeOnly) {
      return null;
    }
    if (!finalEntityThunk || !existingEntityNode) {
      return {};
    }
    const entityNodeToReplace = existingEntityNode;
    const replacementThunk = finalEntityThunk;
    return {
      fix: (fixer) => [
        ...promoteEmbeddedTargetImports(ctx, fixer, targetRefsToPromote),
        ...(entityAligned
          ? []
          : [fixer.replaceText(entityNodeToReplace, replacementThunk)]),
      ],
    };
  }

  const optionProps = optionsObj?.properties.filter(isObjectProperty) ?? [];
  const propName = (prop: ObjectLiteralProperty) =>
    ASTUtils.getPropertyName(prop, source.getScope(prop));
  const arrayProp = optionProps.findLast((prop) => propName(prop) === "array");
  const nullableProp = optionProps.findLast(
    (prop) => propName(prop) === "nullable",
  );
  const isTrueOption = (prop: ObjectLiteralProperty | undefined) =>
    prop?.value.type === AST_NODE_TYPES.Literal && prop.value.value === true;

  const arrayAligned = info.isArray
    ? isTrueOption(arrayProp)
    : arrayProp === undefined;
  const nullableAligned = info.isNullable
    ? isTrueOption(nullableProp)
    : nullableProp === undefined;

  if (
    entityAligned &&
    arrayAligned &&
    nullableAligned &&
    !existingTargetsTypeOnly
  ) {
    return null;
  }

  if (!finalEntityThunk) {
    return {};
  }

  const otherProps = optionProps
    .filter((prop) => {
      const name = propName(prop);
      return name !== "entity" && name !== "array" && name !== "nullable";
    })
    .map((prop) => source.getText(prop));

  const replacementDecoratorText = buildEmbeddedDecorator(
    ctx,
    finalEntityThunk,
    info,
    otherProps,
    style,
  );

  return {
    fix: (fixer) => [
      ...promoteEmbeddedTargetImports(ctx, fixer, targetRefsToPromote),
      fixer.replaceText(decorator, replacementDecoratorText),
    ],
  };
}

/**
 * Builds autofix edits replacing `@Property(...)` or annotating an undecorated `@Embeddable` field with `@Embedded(...)`.
 * @param ctx - Entity property context.
 * @param fixer - ESLint `RuleFixer`.
 * @param member - Target class property node.
 * @param info - Extracted `@Embeddable` property metadata.
 * @param propertyDecorator - Optional `@Property` decorator being replaced.
 * @param canCarryOptions - Whether non-type `@Property` options can be preserved.
 * @returns Array of `RuleFix` edits.
 */
export function buildUseEmbeddedDecoratorFixes(
  ctx: EntityPropertyContext,
  fixer: RuleFixer,
  member: TSESTree.PropertyDefinition,
  info: EmbeddedTypeInfo,
  propertyDecorator?: CallDecorator,
  canCarryOptions = false,
): RuleFix[] {
  const thunk = formatTargetThunk(info.targets);
  const carriedProps =
    propertyDecorator && canCarryOptions
      ? parsePropertyDecorator(ctx, propertyDecorator)
          .otherProps.filter(
            (prop) => prop.key !== "runtimeType" && prop.key !== "array",
          )
          .map((prop) => prop.raw)
      : [];
  const decoratorText = buildEmbeddedDecorator(ctx, thunk, info, carriedProps);
  return [
    ...ctx.importFixes(fixer, DECORATORS_MODULE, ["Embedded"]),
    ...promoteEmbeddedTargetImports(
      ctx,
      fixer,
      info.targets.map((target) => target.reference),
    ),
    propertyDecorator
      ? fixer.replaceText(propertyDecorator, decoratorText)
      : fixer.insertTextBefore(member, `${decoratorText}\n  `),
  ];
}
