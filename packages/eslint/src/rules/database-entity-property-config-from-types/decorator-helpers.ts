import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import type { RuleFix, RuleFixer } from "@typescript-eslint/utils/ts-eslint";
import { isSymbolFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import { getImportedName, getSymbolOriginName } from "../../utils/imports.js";
import { isAlignedColumnType } from "./column-type-validators.js";
import {
  CORE_MODULE,
  CRYPT_MODULE,
  DECORATOR_MODULES,
  DECORATORS_MODULE,
  type EntityPropertyContext,
  FULL_TEXT_MODULES,
  INHERITED_ENTITY_DECORATORS,
  isCallDecorator,
  isStaticUndefined,
  type ParsedEnumDecorator,
  type ParsedPropertyDecorator,
  PROPERTY_LIKE_DECORATORS,
  type RawPropertyEntry,
  resolveStringLiteralValue,
  type RuntimeTypeSpec,
  type TypeInfo,
} from "./shared.js";

/**
 * Generates fixes adding the `Opt` type import from `@mikro-orm/core`.
 * @param ctx - Entity property context.
 * @param fixer - ESLint `RuleFixer`.
 * @returns Array of `RuleFix` edits.
 */
export function addOptImport(
  ctx: EntityPropertyContext,
  fixer: RuleFixer,
): RuleFix[] {
  return ctx.importFixes(fixer, CORE_MODULE, ["Opt"], false);
}

/**
 * Generates fixes adding the `Enum` decorator import.
 * @param ctx - Entity property context.
 * @param fixer - ESLint `RuleFixer`.
 * @returns Array of `RuleFix` edits.
 */
export function addEnumImport(
  ctx: EntityPropertyContext,
  fixer: RuleFixer,
): RuleFix[] {
  return ctx.importFixes(fixer, DECORATORS_MODULE, ["Enum"]);
}

/**
 * Generates fixes adding `@Property` and optional `t` imports.
 * @param ctx - Entity property context.
 * @param fixer - ESLint `RuleFixer`.
 * @param info - Normalized TypeScript property metadata.
 * @returns Array of `RuleFix` edits.
 */
export function addPropertyDecoratorImports(
  ctx: EntityPropertyContext,
  fixer: RuleFixer,
  info: TypeInfo,
): RuleFix[] {
  return [
    ...ctx.importFixes(fixer, DECORATORS_MODULE, ["Property"]),
    ...(info.propertyType?.startsWith("t.")
      ? ctx.importFixes(fixer, CORE_MODULE, ["t"])
      : []),
  ];
}

/**
 * Wraps a type text string with the locally bound `Opt<...>` wrapper.
 * @param ctx - Entity property context.
 * @param typeString - Existing TypeScript type text.
 * @returns Wrapped `Opt<typeString>` text.
 */
export function wrapWithOpt(
  ctx: EntityPropertyContext,
  typeString: string,
): string {
  return `${ctx.coreBinding("Opt")}<${typeString}>`;
}

/**
 * Formats an `@Enum(...)` decorator invocation string.
 * @param ctx - Entity property context.
 * @param info - Normalized TypeScript property metadata.
 * @param otherProps - Preserved non-managed options.
 * @param existingItems - Existing `items` expression text, if any.
 * @returns Formatted decorator string.
 */
export function buildEnumDecorator(
  ctx: EntityPropertyContext,
  info: TypeInfo,
  otherProps: RawPropertyEntry[] = [],
  existingItems?: string | null,
): string {
  const options: string[] = [];

  if (existingItems) {
    options.push(`items: ${existingItems}`);
  } else if (info.typeName) {
    options.push(`items: () => ${info.typeName}`);
  }

  if (info.isArray && !otherProps.some((prop) => prop.key === "array")) {
    options.push("array: true");
  }

  for (const prop of otherProps) {
    options.push(prop.raw);
  }

  if (info.isNullable) {
    options.push("nullable: true");
  }

  if (options.length === 0) {
    return `@${ctx.decoratorBinding("Enum")}()`;
  }

  return `@${ctx.decoratorBinding("Enum")}({ ${options.join(", ")} })`;
}

/**
 * Formats a `@Property(...)` or `@PrimaryKey(...)` decorator invocation string.
 * @param ctx - Entity property context.
 * @param info - Normalized TypeScript property metadata.
 * @param otherProps - Preserved non-managed options.
 * @param decoratorName - Canonical decorator name.
 * @returns Formatted decorator string.
 */
export function buildPropertyDecorator(
  ctx: EntityPropertyContext,
  info: TypeInfo,
  otherProps: RawPropertyEntry[] = [],
  decoratorName = "Property",
): string {
  const binding = ctx.decoratorBinding(decoratorName);
  const options: string[] = [];

  if (info.propertyType) {
    options.push(
      `type: ${info.propertyType.replace(/^t\./, `${ctx.coreBinding("t")}.`)}`,
    );
  }

  for (const prop of otherProps) {
    options.push(prop.raw);
  }

  if (info.isNullable) {
    options.push("nullable: true");
  }

  if (options.length === 0) {
    return `@${binding}()`;
  }

  return `@${binding}({ ${options.join(", ")} })`;
}

/**
 * Builds an insertion fix adding `@Property(...)` above `property`.
 * @param ctx - Entity property context.
 * @param fixer - ESLint `RuleFixer`.
 * @param property - Target class property node.
 * @param info - Normalized TypeScript property metadata.
 * @returns `RuleFix` inserting the formatted decorator.
 */
export function addPropertyDecorator(
  ctx: EntityPropertyContext,
  fixer: RuleFixer,
  property: TSESTree.PropertyDefinition,
  info: TypeInfo,
): RuleFix {
  const newDecoratorText = buildPropertyDecorator(ctx, info);
  return fixer.insertTextBefore(property, `${newDecoratorText}\n  `);
}

/**
 * Computes the replacement text for an existing `@Property` / `@PrimaryKey` decorator aligned to `info`.
 * @param ctx - Entity property context.
 * @param info - Normalized TypeScript property metadata.
 * @param currentConfig - Parsed current decorator configuration.
 * @param decoratorName - Canonical decorator name.
 * @returns Replacement decorator string.
 */
export function resolveAlignedDecoratorText(
  ctx: EntityPropertyContext,
  info: TypeInfo,
  currentConfig: ParsedPropertyDecorator,
  decoratorName = "Property",
): string {
  const finalInfo = { ...info };

  if (decoratorName === "PrimaryKey" && finalInfo.propertyType === "t.float") {
    finalInfo.propertyType = "t.integer";
  }

  if (
    finalInfo.propertyType &&
    isAlignedColumnType(ctx, info, currentConfig, finalInfo.propertyType)
  ) {
    finalInfo.propertyType = currentConfig.type;
  } else if (
    (finalInfo.propertyType === null || finalInfo.propertyType === "t.json") &&
    isAlignedColumnType(ctx, info, currentConfig, "t.json")
  ) {
    finalInfo.propertyType = currentConfig.type;
  }

  return buildPropertyDecorator(
    ctx,
    finalInfo,
    currentConfig.otherProps,
    decoratorName,
  );
}

/**
 * Checks whether a class declaration carries MikroORM's `@Entity(...)` decorator.
 * @param ctx - Entity property context.
 * @param node - Class declaration AST node.
 * @returns True when decorated with `@Entity(...)`.
 */
export function isEntityClass(
  ctx: EntityPropertyContext,
  node: TSESTree.ClassDeclaration,
): boolean {
  return node.decorators.some(
    (decorator) =>
      isCallDecorator(decorator) &&
      ctx.decoratorName(decorator.expression.callee) === "Entity",
  );
}

/**
 * Extracts `type`, `nullable`, `runtimeType`, and preserved entries from a `@Property`-like decorator.
 * @param ctx - Entity property context.
 * @param decorator - Decorator AST node.
 * @returns Parsed decorator configuration.
 */
export function parsePropertyDecorator(
  ctx: EntityPropertyContext,
  decorator: TSESTree.Decorator,
): ParsedPropertyDecorator {
  const callExpr = decorator.expression;
  if (
    callExpr.type !== AST_NODE_TYPES.CallExpression ||
    callExpr.arguments.length === 0
  ) {
    return { type: null, nullable: false, otherProps: [] };
  }

  const firstArg = callExpr.arguments[0];
  if (firstArg.type !== AST_NODE_TYPES.ObjectExpression) {
    return { type: null, nullable: false, otherProps: [] };
  }

  let type: string | null = null;
  let typeNode: TSESTree.Node | undefined;
  let runtimeType: RuntimeTypeSpec | undefined;
  let typeReference: TSESTree.Node | undefined;
  let nullable = false;
  const otherProps: RawPropertyEntry[] = [];

  for (const prop of firstArg.properties) {
    if (prop.type === AST_NODE_TYPES.SpreadElement) {
      otherProps.push({ key: null, raw: ctx.source.getText(prop) });
      continue;
    }
    const key = ASTUtils.getPropertyName(prop, ctx.source.getScope(prop));

    if (key === "type") {
      typeNode = prop.value;
      type = ctx.source.getText(prop.value);
      const memberProp =
        prop.value.type === AST_NODE_TYPES.MemberExpression &&
        !prop.value.computed &&
        ctx.coreName(prop.value.object) === "t"
          ? ASTUtils.getPropertyName(prop.value)
          : null;
      if (memberProp && prop.value.type === AST_NODE_TYPES.MemberExpression) {
        type = `t.${memberProp}`;
        typeReference = prop.value.object;
      } else if (
        prop.value.type === AST_NODE_TYPES.NewExpression &&
        prop.value.callee.type === AST_NODE_TYPES.MemberExpression &&
        !prop.value.callee.computed &&
        ASTUtils.getPropertyName(prop.value.callee) !== null &&
        ctx.coreName(prop.value.callee.object) === "t"
      ) {
        typeReference = prop.value.callee.object;
      } else {
        const reference =
          prop.value.type === AST_NODE_TYPES.NewExpression
            ? prop.value.callee
            : prop.value;
        if (
          getImportedName(
            ctx.source,
            FULL_TEXT_MODULES,
            reference,
            ctx.filename,
          ) === "FullTextType" ||
          getImportedName(ctx.source, CRYPT_MODULE, reference, ctx.filename) ===
            "EncryptedType" ||
          ctx.coreName(reference) !== null
        ) {
          typeReference = reference;
        }
      }
    } else if (key === "nullable") {
      if (
        prop.value.type === AST_NODE_TYPES.Literal &&
        prop.value.value === true
      ) {
        nullable = true;
      }
    } else {
      if (key === "runtimeType" && !isStaticUndefined(ctx, prop.value)) {
        runtimeType = {
          present: true,
          value: resolveStringLiteralValue(ctx, prop.value),
        };
      }
      otherProps.push({
        key,
        raw: ctx.source.getText(prop),
      });
    }
  }

  return {
    type,
    typeNode,
    runtimeType,
    nullable,
    otherProps,
    typeReference,
  };
}

/**
 * Extracts `items`, `nullable`, and preserved options from an `@Enum` decorator.
 * @param ctx - Entity property context.
 * @param decorator - Decorator AST node.
 * @returns Parsed `@Enum` decorator configuration.
 */
export function parseEnumDecorator(
  ctx: EntityPropertyContext,
  decorator: TSESTree.Decorator,
): ParsedEnumDecorator {
  const callExpr = decorator.expression;
  if (
    callExpr.type !== AST_NODE_TYPES.CallExpression ||
    callExpr.arguments.length === 0
  ) {
    return { items: null, nullable: false, otherProps: [] };
  }

  const firstArg = callExpr.arguments[0];
  if (firstArg.type !== AST_NODE_TYPES.ObjectExpression) {
    return { items: null, nullable: false, otherProps: [] };
  }

  let items: string | null = null;
  let nullable = false;
  const otherProps: RawPropertyEntry[] = [];

  for (const prop of firstArg.properties) {
    if (prop.type === AST_NODE_TYPES.SpreadElement) {
      otherProps.push({ key: null, raw: ctx.source.getText(prop) });
      continue;
    }
    const key = ASTUtils.getPropertyName(prop, ctx.source.getScope(prop));

    if (key === "items") {
      items = ctx.source.getText(prop.value);
    } else if (key === "nullable") {
      if (
        prop.value.type === AST_NODE_TYPES.Literal &&
        prop.value.value === true
      ) {
        nullable = true;
      }
    } else {
      otherProps.push({
        key,
        raw: ctx.source.getText(prop),
      });
    }
  }

  return { items, nullable, otherProps };
}

/**
 * Finds unimported `Opt` type references inside an entity class's property annotations.
 * @param ctx - Entity property context.
 * @param node - Entity class declaration node.
 * @returns Identifier nodes referencing an unbound `Opt`.
 */
export function findMissingOptIdentifiers(
  ctx: EntityPropertyContext,
  node: TSESTree.ClassDeclaration,
): TSESTree.Identifier[] {
  const annotations = node.body.body
    .filter(ASTUtils.isNodeOfType(AST_NODE_TYPES.PropertyDefinition))
    .flatMap((member) =>
      member.typeAnnotation ? [member.typeAnnotation] : [],
    );
  return (ctx.source.scopeManager?.globalScope?.through ?? []).flatMap(
    (reference) =>
      ASTUtils.isIdentifier(reference.identifier) &&
      reference.identifier.name === "Opt" &&
      reference.identifier.parent.type === AST_NODE_TYPES.TSTypeReference &&
      annotations.some(
        (annotation) =>
          annotation.range[0] <= reference.identifier.range[0] &&
          annotation.range[1] >= reference.identifier.range[1],
      )
        ? [reference.identifier]
        : [],
  );
}

/**
 * Collects runtime decorator callee and `type:` references inside an entity class.
 * @param ctx - Entity property context.
 * @param node - Entity class declaration node.
 * @returns AST nodes representing runtime decorator/column references.
 */
export function collectRuntimeReferences(
  ctx: EntityPropertyContext,
  node: TSESTree.ClassDeclaration,
): TSESTree.Node[] {
  const runtimeReferences: TSESTree.Node[] = [];
  for (const decorator of node.decorators) {
    if (
      isCallDecorator(decorator) &&
      ctx.decoratorName(decorator.expression.callee) !== null
    ) {
      runtimeReferences.push(decorator.expression.callee);
    }
  }
  for (const member of node.body.body) {
    if (!("decorators" in member)) {
      continue;
    }
    for (const decorator of member.decorators) {
      if (!isCallDecorator(decorator)) {
        continue;
      }
      const name = ctx.decoratorName(decorator.expression.callee);
      if (name === null) {
        continue;
      }
      runtimeReferences.push(decorator.expression.callee);
      if (
        member.type === AST_NODE_TYPES.PropertyDefinition &&
        PROPERTY_LIKE_DECORATORS.has(name)
      ) {
        const reference = parsePropertyDecorator(ctx, decorator).typeReference;
        if (reference) {
          runtimeReferences.push(reference);
        }
      }
    }
  }
  return runtimeReferences;
}

/**
 * Checks whether a decorator call uses spread syntax in arguments or its options object.
 * @param call - Decorator call expression.
 * @returns True when spread arguments or spread properties are present.
 */
export function hasSpreadArgumentOrOption(
  call: TSESTree.CallExpression,
): boolean {
  return call.arguments.some(
    (argument) =>
      argument.type === AST_NODE_TYPES.SpreadElement ||
      (argument.type === AST_NODE_TYPES.ObjectExpression &&
        argument.properties.some(
          (option) => option.type === AST_NODE_TYPES.SpreadElement,
        )),
  );
}

/**
 * Checks whether a `declare` property shadows an already-decorated column on a superclass.
 * @param ctx - Entity property context.
 * @param node - Entity class declaration.
 * @param member - `declare` class property definition.
 * @returns True when a base class already declares or inherits a database decorator on this field.
 */
export function isInheritedDecoratedColumn(
  ctx: EntityPropertyContext,
  node: TSESTree.ClassDeclaration,
  member: TSESTree.PropertyDefinition,
): boolean {
  if (
    !member.declare ||
    !node.superClass ||
    member.key.type !== AST_NODE_TYPES.Identifier
  ) {
    return false;
  }
  const parent = ctx.checker.getTypeAtLocation(
    ctx.parserServices.esTreeNodeToTSNodeMap.get(node.superClass),
  );
  const field = member.key.name;
  return parent.getConstructSignatures().some((signature) =>
    signature
      .getReturnType()
      .getProperty(field)
      ?.declarations?.some((decl) => {
        // Published declaration files omit decorators. An autofix could shadow their mapping.
        if (decl.getSourceFile().isDeclarationFile) {
          return true;
        }
        if (!ts.canHaveDecorators(decl)) {
          return false;
        }
        return ts.getDecorators(decl)?.some(({ expression }) => {
          if (!ts.isCallExpression(expression)) {
            return false;
          }
          const symbol = ctx.checker.getSymbolAtLocation(expression.expression);
          if (!symbol) {
            return false;
          }
          const target = isSymbolFlagSet(symbol, ts.SymbolFlags.Alias)
            ? ctx.checker.getAliasedSymbol(symbol)
            : symbol;
          const name = getSymbolOriginName(target, DECORATOR_MODULES);
          return name !== null && INHERITED_ENTITY_DECORATORS.has(name);
        });
      }),
  );
}
