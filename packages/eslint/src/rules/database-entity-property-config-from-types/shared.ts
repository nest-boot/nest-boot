import {
  AST_NODE_TYPES,
  ASTUtils,
  ESLintUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import type {
  RuleContext,
  RuleFix,
  RuleFixer,
  SourceCode,
} from "@typescript-eslint/utils/ts-eslint";
import { isTypeFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import { ensureNamedImportFixes } from "../../utils/import-fixes.js";
import {
  getImportedName,
  getLocalImportBinding,
  hasNamedImport,
} from "../../utils/imports.js";

/** Call-expression decorator AST node. */
export type CallDecorator = TSESTree.Decorator & {
  expression: TSESTree.CallExpression;
};

export const CORE_MODULE = "@mikro-orm/core";
export const DECORATORS_MODULE = "@mikro-orm/decorators/legacy";
export const CRYPT_MODULE = "@nest-boot/database-crypt";
export const FULL_TEXT_MODULES = [
  "@mikro-orm/sql",
  "@mikro-orm/postgresql",
  "@mikro-orm/pglite",
] as const;
export const DECORATOR_MODULES = [
  DECORATORS_MODULE,
  "@nest-boot/auth",
  "@nest-boot/database",
  CRYPT_MODULE,
] as const;

export const RELATION_DECORATORS = new Set([
  "OneToOne",
  "OneToMany",
  "ManyToOne",
  "ManyToMany",
  "TenantManyToOne",
  "UserManyToOne",
  "WorkspaceManyToOne",
  "WorkspaceMemberManyToOne",
]);

export const PROPERTY_LIKE_DECORATORS = new Set(["Property", "PrimaryKey"]);

export const INHERITED_ENTITY_DECORATORS = new Set([
  ...PROPERTY_LIKE_DECORATORS,
  "EncryptedProperty",
  "SearchableProperty",
  "Enum",
  ...RELATION_DECORATORS,
]);

export const SEARCHABLE_MANAGED_OPTIONS = new Set([
  "type",
  "index",
  "onCreate",
  "onUpdate",
]);

export const ENCRYPTED_MANAGED_OPTIONS = new Set([
  "type",
  "columnType",
  "columnTypes",
  "length",
]);

export const STRING_COLUMN_TYPES = new Set([
  "t.string",
  "t.text",
  "t.uuid",
  "t.character",
  "t.date",
  "t.time",
  "StringType",
  "TextType",
  "UuidType",
  "CharacterType",
  "DateType",
  "TimeType",
]);

export const NUMBER_COLUMN_TYPES = new Set([
  "t.integer",
  "t.smallint",
  "t.tinyint",
  "t.mediumint",
  "t.float",
  "t.double",
  "IntegerType",
  "SmallIntType",
  "TinyIntType",
  "MediumIntType",
  "FloatType",
  "DoubleType",
]);

/**
 * Type guard checking whether a decorator invokes a call expression.
 * @param decorator - Decorator AST node.
 * @returns True when `decorator.expression` is a `CallExpression`.
 */
export function isCallDecorator(
  decorator: TSESTree.Decorator,
): decorator is CallDecorator {
  return decorator.expression.type === AST_NODE_TYPES.CallExpression;
}

/** Normalized TypeScript type metadata extracted from an entity property. */
export interface TypeInfo {
  typeName: string;
  isArray: boolean;
  isNullable: boolean;
  isEnum: boolean;
  propertyType: string | null;
  arrayElementTypeName?: string | null;
  typeReference?: TSESTree.Node;
}

/** Raw object property entry preserved verbatim during decorator rewrites. */
export interface RawPropertyEntry {
  key: string | null;
  raw: string;
}

/** Evaluated runtime type option attached to a property decorator. */
export interface RuntimeTypeSpec {
  present: boolean;
  value: string | null;
}

/** Parsed `@Property` / `@PrimaryKey` decorator configuration. */
export interface ParsedPropertyDecorator {
  type: string | null;
  typeNode?: TSESTree.Node;
  runtimeType?: RuntimeTypeSpec;
  nullable: boolean;
  otherProps: RawPropertyEntry[];
  typeReference?: TSESTree.Node;
}

/** Parsed `@Enum` decorator configuration. */
export interface ParsedEnumDecorator {
  items: string | null;
  nullable: boolean;
  otherProps: RawPropertyEntry[];
}

/** Resolved column type expression metadata from a decorator `type` option. */
export interface ColumnTypeSpec {
  canonical: string | null;
  isNew: boolean;
  hasModeArg: boolean;
  mode: string | null;
  firstArg?: TSESTree.Node;
  isCustomStringType: boolean;
}

/** Edit descriptor computed for `@SearchableProperty` or `@EncryptedProperty`. */
export interface ManagedPropertyEditPlan {
  hasTypeArguments: boolean;
  alignOptions: boolean;
  replacementCallText?: string;
  replacementObjectText?: string;
}

/** Shared per-file analysis context for `database-entity-property-config-from-types`. */
export interface EntityPropertyContext {
  source: Readonly<SourceCode>;
  filename: string;
  readonly importLocation: TSESTree.Node;
  parserServices: ReturnType<typeof ESLintUtils.getParserServices>;
  checker: ts.TypeChecker;
  coreName: (local: TSESTree.Node) => string | null;
  decoratorName: (local: TSESTree.Node) => string | null;
  importFixes: (
    fixer: RuleFixer,
    modules: string | readonly string[],
    names: readonly string[],
    value?: boolean,
  ) => RuleFix[];
  hasImport: (
    modules: string | readonly string[],
    name: string,
    value?: boolean,
  ) => boolean;
  coreBinding: (name: string) => string;
  decoratorBinding: (name: string) => string;
  forClass: (importLocation: TSESTree.Node) => EntityPropertyContext;
}

/**
 * Builds the shared rule context for an entity file.
 * @param context - Active ESLint rule context.
 * @returns Context object bundling TypeScript services and import helpers.
 */
export function createEntityPropertyContext(
  context: Readonly<RuleContext<string, readonly unknown[]>>,
): EntityPropertyContext {
  const source = context.sourceCode;
  const filename = context.filename;
  const parserServices = ESLintUtils.getParserServices(context);
  const checker = parserServices.program.getTypeChecker();
  const coreName = (local: TSESTree.Node) =>
    getImportedName(source, CORE_MODULE, local, filename);
  const decoratorName = (local: TSESTree.Node) =>
    getImportedName(source, DECORATOR_MODULES, local, filename);

  const bindImportLocation = (
    importLocation: TSESTree.Node,
  ): EntityPropertyContext => ({
    source,
    filename,
    importLocation,
    parserServices,
    checker,
    coreName,
    decoratorName,
    importFixes: (fixer, modules, names, value = true) =>
      ensureNamedImportFixes(
        fixer,
        source,
        modules,
        names,
        value,
        importLocation,
        filename,
      ),
    hasImport: (modules, name, value = true) =>
      hasNamedImport(source, modules, name, value, importLocation, filename),
    coreBinding: (name) =>
      getLocalImportBinding(
        source,
        CORE_MODULE,
        name,
        importLocation,
        filename,
      ),
    decoratorBinding: (name) =>
      getLocalImportBinding(
        source,
        DECORATORS_MODULE,
        name,
        importLocation,
        filename,
      ),
    forClass: bindImportLocation,
  });

  return bindImportLocation(source.ast);
}

export const isNullishTypeNode = ASTUtils.isNodeOfTypes([
  AST_NODE_TYPES.TSNullKeyword,
  AST_NODE_TYPES.TSUndefinedKeyword,
]);

/**
 * Maps a base TypeScript type name to its default MikroORM `t.*` property type.
 * @param typeName - Normalized TypeScript type name.
 * @returns Default `t.*` property type string, or null when unmapped.
 */
export function getPropertyType(typeName: string | null): string | null {
  if (!typeName) {
    return null;
  }

  switch (typeName) {
    case "String":
    case "string":
      return "t.string";
    case "Number":
    case "number":
      return "t.float";
    case "Boolean":
    case "boolean":
      return "t.boolean";
    case "BigInt":
    case "bigint":
      return "t.bigint";
    case "Date":
      return "t.datetime";
    case "GraphQLJSONObject":
    case "Record":
      return "t.json";
    default:
      return null;
  }
}

/**
 * Checks whether an AST expression statically or type-checks to `undefined`.
 * @param ctx - Entity property context.
 * @param node - AST expression node.
 * @returns True when `node` evaluates purely to `undefined`.
 */
export function isStaticUndefined(
  ctx: EntityPropertyContext,
  node: TSESTree.Node,
): boolean {
  const evaluated = ASTUtils.getStaticValue(node, ctx.source.getScope(node));
  if (evaluated !== null) {
    return evaluated.value === undefined;
  }
  try {
    const argType = ctx.checker.getTypeAtLocation(
      ctx.parserServices.esTreeNodeToTSNodeMap.get(node),
    );
    return isTypeFlagSet(argType, ts.TypeFlags.Undefined) && !argType.isUnion();
  } catch {
    return false;
  }
}

/**
 * Resolves a static or literal string value from an AST node.
 * @param ctx - Entity property context.
 * @param node - Optional AST node.
 * @returns Resolved string literal value, or null.
 */
export function resolveStringLiteralValue(
  ctx: EntityPropertyContext,
  node?: TSESTree.Node,
): string | null {
  if (!node) {
    return null;
  }
  const evaluated = ASTUtils.getStaticValue(node, ctx.source.getScope(node));
  if (evaluated !== null) {
    return typeof evaluated.value === "string" ? evaluated.value : null;
  }
  try {
    const tsArg = ctx.parserServices.esTreeNodeToTSNodeMap.get(node);
    const argType = ctx.checker.getTypeAtLocation(tsArg);
    if (argType.isStringLiteral()) {
      return argType.value;
    }
  } catch {
    // Leave value unresolved if type lookup fails.
  }
  return null;
}

/**
 * Evaluates `@SearchableProperty(...)` or `@EncryptedProperty(...)` options against property nullability.
 * @param source - ESLint source code.
 * @param decorator - Call-expression decorator node.
 * @param kind - Managed property decorator category (`"encrypted"` or `"searchable"`).
 * @param typeInfo - Normalized property type info, or null when invalid/unknown.
 * @returns Edit plan when fixes are needed, or null when aligned.
 */
export function evaluateManagedPropertyOptions(
  source: Readonly<SourceCode>,
  decorator: CallDecorator,
  kind: "encrypted" | "searchable",
  typeInfo: TypeInfo | null,
): ManagedPropertyEditPlan | null {
  const collapseEmptyObject = kind === "encrypted";
  const managedOptions = collapseEmptyObject
    ? ENCRYPTED_MANAGED_OPTIONS
    : SEARCHABLE_MANAGED_OPTIONS;
  const call = decorator.expression;
  const typeArguments = call.typeArguments;
  const argument = call.arguments.at(0);

  if (argument?.type !== AST_NODE_TYPES.ObjectExpression) {
    if (!argument && collapseEmptyObject && typeInfo?.isNullable) {
      return {
        hasTypeArguments: Boolean(typeArguments),
        alignOptions: true,
        replacementCallText: `${source.getText(call.callee)}({ nullable: true })`,
      };
    }
    return typeArguments
      ? { hasTypeArguments: true, alignOptions: false }
      : null;
  }

  const hasSpread = argument.properties.some(
    (option) => option.type === AST_NODE_TYPES.SpreadElement,
  );
  const optionName = (option: TSESTree.ObjectLiteralElement) =>
    option.type === AST_NODE_TYPES.Property
      ? ASTUtils.getPropertyName(option, source.getScope(option))
      : null;
  const nullableOption = argument.properties.findLast(
    (option) => optionName(option) === "nullable",
  );
  const nullableValue =
    nullableOption?.type === AST_NODE_TYPES.Property &&
    nullableOption.value.type === AST_NODE_TYPES.Literal
      ? nullableOption.value.value
      : undefined;
  const preserveNullableFalse =
    hasSpread &&
    typeInfo !== null &&
    !typeInfo.isNullable &&
    nullableOption !== undefined;
  const nullableAligned =
    typeInfo === null
      ? true
      : typeInfo.isNullable
        ? nullableValue === true
        : preserveNullableFalse
          ? nullableValue === false
          : nullableOption === undefined;
  const hasManaged = argument.properties.some((option) =>
    managedOptions.has(optionName(option) ?? ""),
  );
  const collapseEmpty = collapseEmptyObject && argument.properties.length === 0;
  const alignOptions = hasManaged || !nullableAligned || collapseEmpty;

  if (!typeArguments && !alignOptions) {
    return null;
  }
  if (!alignOptions) {
    return { hasTypeArguments: true, alignOptions: false };
  }

  const options = argument.properties
    .filter((option) => {
      const name = optionName(option);
      if (managedOptions.has(name ?? "")) {
        return false;
      }
      return typeInfo === null || name !== "nullable";
    })
    .map((option) => source.getText(option));
  if (typeInfo?.isNullable) {
    options.push("nullable: true");
  } else if (preserveNullableFalse) {
    options.push("nullable: false");
  }
  if (collapseEmptyObject && options.length === 0) {
    return {
      hasTypeArguments: Boolean(typeArguments),
      alignOptions: true,
      replacementCallText: `${source.getText(call.callee)}()`,
    };
  }
  return {
    hasTypeArguments: Boolean(typeArguments),
    alignOptions: true,
    replacementObjectText:
      options.length === 0 ? "{}" : `{ ${options.join(", ")} }`,
  };
}

/**
 * Formats the inner type text replacing a redundant `Opt<T>` wrapper inside a union.
 * @param source - ESLint source code.
 * @param inner - Inner type argument node of `Opt<T>`.
 * @param memberCount - Total number of union members in the annotation.
 * @returns Replacement type text, parenthesized when required by union precedence.
 */
export function formatRedundantOptReplacement(
  source: Readonly<SourceCode>,
  inner: TSESTree.TypeNode,
  memberCount: number,
): string {
  const text = source.getText(inner);
  const needsParens =
    memberCount > 1 &&
    [
      AST_NODE_TYPES.TSFunctionType,
      AST_NODE_TYPES.TSConstructorType,
      AST_NODE_TYPES.TSConditionalType,
    ].some((kind) => kind === inner.type);
  return needsParens ? `(${text})` : text;
}
