import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import type { RuleFix, RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import * as ts from "typescript";

import { promoteTypeImportFixes } from "../import-fixes.js";
import { isTypeOnlyImportReference } from "../imports.js";
import {
  hasSpreadArgumentOrOption,
  parsePropertyDecorator,
} from "./decorator-helpers.js";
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
} from "./shared.js";

export {
  type EmbeddedTargetClass,
  type EmbeddedTypeInfo,
  extractEmbeddedTypeInfo,
};

/**
 * Unwraps TypeScript assertion expressions inside a target thunk.
 * @param node - Expression AST node.
 * @returns Innermost runtime target expression.
 */
function unwrapRuntimeTarget(node: TSESTree.Expression): TSESTree.Expression {
  let current = node;
  while (
    current.type === AST_NODE_TYPES.TSAsExpression ||
    current.type === AST_NODE_TYPES.TSTypeAssertion ||
    current.type === AST_NODE_TYPES.TSSatisfiesExpression ||
    current.type === AST_NODE_TYPES.TSNonNullExpression
  ) {
    current = current.expression;
  }
  return current;
}

/**
 * Formats a synthesized entity thunk (`() => Target` or `() => [A, B]`) when safe to emit.
 * @param info - Extracted embedded type metadata.
 * @returns Thunk expression text, or null when target synthesis is unsafe.
 */
function formatExpectedEntityThunk(info: EmbeddedTypeInfo): string | null {
  if (!info.canSynthesizeTargetThunk || info.targets.length === 0) {
    return null;
  }
  if (info.targets.length === 1) {
    return `() => ${info.targets[0].text}`;
  }
  return `() => [${info.targets.map((target) => target.text).join(", ")}]`;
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
  let body: TSESTree.Expression | null = null;
  if (
    node.type === AST_NODE_TYPES.ArrowFunctionExpression &&
    node.body.type !== AST_NODE_TYPES.BlockStatement
  ) {
    body = unwrapRuntimeTarget(node.body);
  } else if (
    (node.type === AST_NODE_TYPES.ArrowFunctionExpression ||
      node.type === AST_NODE_TYPES.FunctionExpression) &&
    node.body.type === AST_NODE_TYPES.BlockStatement &&
    node.body.body.length === 1 &&
    node.body.body[0].type === AST_NODE_TYPES.ReturnStatement &&
    node.body.body[0].argument
  ) {
    body = unwrapRuntimeTarget(node.body.body[0].argument);
  }
  if (!body) {
    return null;
  }
  if (body.type === AST_NODE_TYPES.ArrayExpression) {
    const expressions: TSESTree.Expression[] = [];
    for (const elem of body.elements) {
      if (!elem || elem.type === AST_NODE_TYPES.SpreadElement) {
        return null;
      }
      expressions.push(unwrapRuntimeTarget(elem));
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
  const call = decorator.expression;
  const calleeTypeOnly = isTypeOnlyImportReference(source, call.callee);

  if (!info || hasSpreadArgumentOrOption(call)) {
    return calleeTypeOnly
      ? { fix: (fixer) => promoteTypeImportFixes(fixer, source, [call.callee]) }
      : null;
  }

  let existingEntityNode: TSESTree.Expression | null = null;
  let optionsObj: TSESTree.ObjectExpression | null = null;
  let style: "positional" | "object" = "positional";
  let hasDynamicOptionsVar = false;

  if (call.arguments.length === 1) {
    const first = call.arguments[0];
    if (first.type === AST_NODE_TYPES.ObjectExpression) {
      optionsObj = first;
      const entityProp = first.properties.findLast(
        (prop) =>
          prop.type === AST_NODE_TYPES.Property &&
          ASTUtils.getPropertyName(prop, source.getScope(prop)) === "entity",
      );
      if (entityProp?.type === AST_NODE_TYPES.Property) {
        existingEntityNode = entityProp.value;
        style = "object";
      }
    } else if (first.type !== AST_NODE_TYPES.SpreadElement) {
      existingEntityNode = first;
    }
  } else if (call.arguments.length === 2) {
    const [first, second] = call.arguments;
    if (first.type !== AST_NODE_TYPES.SpreadElement) {
      existingEntityNode = first;
    }
    if (second.type === AST_NODE_TYPES.ObjectExpression) {
      optionsObj = second;
    } else {
      hasDynamicOptionsVar = true;
    }
  } else if (call.arguments.length > 2) {
    return calleeTypeOnly
      ? { fix: (fixer) => promoteTypeImportFixes(fixer, source, [call.callee]) }
      : null;
  }

  const expectedThunk = formatExpectedEntityThunk(info);
  let entityAligned = false;
  let finalEntityThunk = expectedThunk;
  let existingTargetRefs: TSESTree.Expression[] = [];

  if (existingEntityNode) {
    const parsedThunk = parseEntityThunkTargets(existingEntityNode);
    if (!parsedThunk) {
      entityAligned = true;
      finalEntityThunk = source.getText(existingEntityNode);
    } else {
      existingTargetRefs = parsedThunk.expressions;
      if (info.targets.length === 0) {
        const actual = parsedThunk.expressions[0];
        const actualSym =
          !parsedThunk.isArrayThunk &&
          parsedThunk.expressions.length === 1 &&
          actual
            ? resolveTargetSymbol(ctx, actual)
            : undefined;
        if (
          parsedThunk.isArrayThunk ||
          actualSym === undefined ||
          isCompatibleConcreteEmbeddableTarget(
            ctx,
            actualSym,
            info.elementTsType,
          )
        ) {
          entityAligned = true;
          finalEntityThunk = source.getText(existingEntityNode);
        }
      } else if (info.targets.length === 1) {
        const expected = info.targets[0];
        const actual = parsedThunk.expressions[0];
        const actualSym = actual ? resolveTargetSymbol(ctx, actual) : undefined;
        const matchesExact =
          !parsedThunk.isArrayThunk &&
          parsedThunk.expressions.length === 1 &&
          (expected.symbol && actualSym
            ? expected.symbol === actualSym
            : source.getText(actual) === expected.text);
        const matchesConcreteSubclass =
          !parsedThunk.isArrayThunk &&
          parsedThunk.expressions.length === 1 &&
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
        parsedThunk.isArrayThunk &&
        parsedThunk.expressions.length === info.targets.length
      ) {
        const matchesAll = info.targets.every((expected) =>
          parsedThunk.expressions.some((actual) => {
            const actualSym = resolveTargetSymbol(ctx, actual);
            return expected.symbol && actualSym
              ? expected.symbol === actualSym
              : source.getText(actual) === expected.text;
          }),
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

  if (hasDynamicOptionsVar) {
    if (entityAligned && !calleeTypeOnly && !existingTargetsTypeOnly) {
      return null;
    }
    if (!finalEntityThunk || !existingEntityNode) {
      return {};
    }
    const entityNodeToReplace = existingEntityNode;
    const replacementThunk = finalEntityThunk;
    return {
      fix: (fixer) => [
        ...ctx.importFixes(fixer, DECORATORS_MODULE, ["Embedded"]),
        ...promoteEmbeddedTargetImports(
          ctx,
          fixer,
          entityAligned
            ? existingTargetRefs
            : info.targets.map((target) => target.reference),
        ),
        ...(entityAligned
          ? []
          : [fixer.replaceText(entityNodeToReplace, replacementThunk)]),
      ],
    };
  }

  const propName = (prop: TSESTree.ObjectLiteralElement) =>
    prop.type === AST_NODE_TYPES.Property
      ? ASTUtils.getPropertyName(prop, source.getScope(prop))
      : null;
  const arrayProp = optionsObj?.properties.findLast(
    (prop) => propName(prop) === "array",
  );
  const nullableProp = optionsObj?.properties.findLast(
    (prop) => propName(prop) === "nullable",
  );
  const isTrueOption = (prop: TSESTree.ObjectLiteralElement | undefined) =>
    prop?.type === AST_NODE_TYPES.Property &&
    prop.value.type === AST_NODE_TYPES.Literal &&
    prop.value.value === true;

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
    !calleeTypeOnly &&
    !existingTargetsTypeOnly
  ) {
    return null;
  }

  if (!finalEntityThunk) {
    return {};
  }

  const otherProps = (optionsObj?.properties ?? [])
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
      ...ctx.importFixes(fixer, DECORATORS_MODULE, ["Embedded"]),
      ...promoteEmbeddedTargetImports(
        ctx,
        fixer,
        entityAligned
          ? existingTargetRefs
          : info.targets.map((target) => target.reference),
      ),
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
  const thunk = formatExpectedEntityThunk(info) ?? "() => Object";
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
    ...(ctx.hasImport(DECORATORS_MODULE, "Embedded")
      ? []
      : ctx.importFixes(fixer, DECORATORS_MODULE, ["Embedded"])),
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
