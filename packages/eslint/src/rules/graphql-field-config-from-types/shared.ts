import {
  AST_NODE_TYPES,
  ASTUtils,
  ESLintUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import type { RuleContext } from "@typescript-eslint/utils/ts-eslint";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";
import {
  isSymbolFlagSet,
  isTypeFlagSet,
  unionConstituents,
} from "ts-api-utils";
import * as ts from "typescript";

import { getImportedName, getLocalImportBinding } from "../../utils/imports.js";

export const GRAPHQL_MODULES = ["@nestjs/graphql", "@nest-boot/graphql"];
export const JSON_MODULE = "graphql-type-json";

export const BUILT_IN_JS_CONSTRUCTORS = new Set([
  "Number",
  "String",
  "Boolean",
  "Array",
  "Object",
  "Function",
  "Symbol",
  "BigInt",
]);

/** Normalized GraphQL type metadata extracted from a field declaration. */
export interface TypeInfo {
  typeName: string | null;
  isArray: boolean;
  arrayDepth?: number;
  isNullable: boolean;
  isItemsNullable?: boolean;
  isCustomType?: boolean;
  unautofixableCustomType?: boolean;
  typeReference?: TSESTree.Node;
  targetTypeNode?: TSESTree.TypeNode;
  fullTypeNode?: TSESTree.TypeNode;
  resolvedTargetTsType?: ts.Type;
  resolvedRawItemTsType?: ts.Type;
  compatibleScalar?: string;
  isWholeValueScalar?: boolean;
  scalarExpression?: string;
}

/** Normalized GraphQL `nullable` option value. */
export type ExpectedNullableOption = true | "items" | "itemsAndList" | null;

/** Handling mode configured for sibling property decorators. */
export type DecoratorBehavior = "ignore" | "remove";

/** Rule options for `graphql-field-config-from-types`. */
export interface Options {
  decorators?: Record<string, DecoratorBehavior>;
}

/** Shared per-file analysis context for `graphql-field-config-from-types`. */
export interface GraphqlFieldContext {
  source: Readonly<SourceCode>;
  filename: string;
  readonly importLocation: TSESTree.Node;
  ormModules: string[];
  ormTypeName: (name: TSESTree.Node) => string | null;
  program: ts.Program | undefined;
  esTreeNodeToTSNodeMap:
    | ReturnType<typeof ESLintUtils.getParserServices>["esTreeNodeToTSNodeMap"]
    | null;
  checker: ts.TypeChecker | undefined;
  decoratorName: (name: TSESTree.Node) => string | null;
  scalarBinding: (name: string) => string;
  typeBinding: (info: TypeInfo) => string;
  fieldBinding: () => string;
  findRootVariable: (node: TSESTree.Node) => Scope.Variable | null;
  hasResolvedBinding: (node: TSESTree.Node) => boolean;
  hasDeclaredBinding: (node: TSESTree.Node) => boolean;
  forClass: (importLocation: TSESTree.Node) => GraphqlFieldContext;
}

/**
 * Returns the candidate module list exporting a GraphQL scalar name.
 * @param name - Canonical GraphQL scalar or type name.
 * @returns Module specifier or list exporting `name`.
 */
export function scalarModules(name: string): string | string[] {
  return name === "GraphQLJSONObject" ? JSON_MODULE : GRAPHQL_MODULES;
}

/**
 * Builds the shared rule context for a GraphQL model file.
 * @param context - Active ESLint rule context.
 * @returns Context object bundling TypeScript services and GraphQL import helpers.
 */
export function createGraphqlFieldContext(
  context: Readonly<RuleContext<string, readonly unknown[]>>,
): GraphqlFieldContext {
  const source = context.sourceCode;
  const filename = context.filename;
  const ormModules = [
    "@mikro-orm/core",
    "@mikro-orm/decorators/legacy",
    ...source.ast.body.flatMap((node) =>
      node.type === AST_NODE_TYPES.ImportDeclaration &&
      node.source.value.startsWith("@mikro-orm/")
        ? [node.source.value]
        : [],
    ),
  ];

  const parserServices = ESLintUtils.getParserServices(context, true);
  const program = parserServices.program ?? undefined;
  const esTreeNodeToTSNodeMap = parserServices.esTreeNodeToTSNodeMap ?? null;
  const checker = program?.getTypeChecker();

  const findRootVariable = (node: TSESTree.Node): Scope.Variable | null => {
    const identifier =
      node.type === AST_NODE_TYPES.MemberExpression ? node.object : node;
    return ASTUtils.isIdentifier(identifier)
      ? ASTUtils.findVariable(source.getScope(identifier), identifier)
      : null;
  };
  const ormTypeName = (name: TSESTree.Node) =>
    getImportedName(source, ormModules, name, filename);
  const decoratorName = (name: TSESTree.Node) =>
    getImportedName(source, GRAPHQL_MODULES, name, filename);
  const hasResolvedBinding = (node: TSESTree.Node) =>
    findRootVariable(node) !== null;
  const hasDeclaredBinding = (node: TSESTree.Node) =>
    (findRootVariable(node)?.defs.length ?? 0) > 0;

  const bindImportLocation = (
    importLocation: TSESTree.Node,
  ): GraphqlFieldContext => {
    const scalarBinding = (name: string) =>
      ["Int", "Float", "ID", "GraphQLJSONObject"].includes(name)
        ? getLocalImportBinding(
            source,
            scalarModules(name),
            name,
            importLocation,
            filename,
          )
        : name;

    return {
      source,
      filename,
      importLocation,
      ormModules,
      ormTypeName,
      program,
      esTreeNodeToTSNodeMap,
      checker,
      decoratorName,
      scalarBinding,
      typeBinding: (info) =>
        info.scalarExpression ??
        (info.isCustomType
          ? (info.typeName ?? "")
          : scalarBinding(info.typeName ?? "")),
      fieldBinding: () =>
        getLocalImportBinding(
          source,
          GRAPHQL_MODULES,
          "Field",
          importLocation,
          filename,
        ),
      findRootVariable,
      hasResolvedBinding,
      hasDeclaredBinding,
      forClass: bindImportLocation,
    };
  };

  return bindImportLocation(source.ast);
}

export const isNullishTypeNode = ASTUtils.isNodeOfTypes([
  AST_NODE_TYPES.TSNullKeyword,
  AST_NODE_TYPES.TSUndefinedKeyword,
]);

const isTypeAssertionLike = ASTUtils.isNodeOfTypes([
  AST_NODE_TYPES.TSAsExpression,
  AST_NODE_TYPES.TSTypeAssertion,
  AST_NODE_TYPES.TSSatisfiesExpression,
  AST_NODE_TYPES.TSNonNullExpression,
]);

/**
 * Unwraps nested TypeScript type assertions and non-null expressions.
 * @param node - AST expression node.
 * @returns Innermost non-assertion AST node.
 */
export function unwrapTypeAssertions(node: TSESTree.Node): TSESTree.Node {
  let current = node;
  while (isTypeAssertionLike(current)) {
    current = current.expression;
  }
  return current;
}

/**
 * Maps a TypeScript keyword AST node kind to its GraphQL scalar name.
 * @param typeNodeType - AST node kind.
 * @returns GraphQL scalar name (`Boolean`, `String`, `Float`), or null.
 */
export function scalarFromTsKeyword(
  typeNodeType: AST_NODE_TYPES,
): string | null {
  switch (typeNodeType) {
    case AST_NODE_TYPES.TSBooleanKeyword:
      return "Boolean";
    case AST_NODE_TYPES.TSStringKeyword:
      return "String";
    case AST_NODE_TYPES.TSNumberKeyword:
      // Default number → Float (GraphQL default is also Float; Int must be declared explicitly)
      return "Float";
    default:
      return null;
  }
}

/**
 * Maps a TypeScript literal type AST node to its GraphQL scalar name.
 * @param node - Type AST node.
 * @returns GraphQL scalar name, or null.
 */
export function scalarFromTsLiteral(node: TSESTree.TypeNode): string | null {
  if (node.type !== AST_NODE_TYPES.TSLiteralType) {
    return null;
  }
  if (node.literal.type === AST_NODE_TYPES.TemplateLiteral) {
    return "String";
  }
  if (node.literal.type === AST_NODE_TYPES.Literal) {
    if (typeof node.literal.value === "string") {
      return "String";
    }
    if (typeof node.literal.value === "number") {
      return "Float";
    }
    if (typeof node.literal.value === "boolean") {
      return "Boolean";
    }
  }
  if (
    node.literal.type === AST_NODE_TYPES.UnaryExpression &&
    node.literal.operator === "-" &&
    node.literal.argument.type === AST_NODE_TYPES.Literal &&
    typeof node.literal.argument.value === "number"
  ) {
    return "Float";
  }
  return null;
}

/**
 * Extracts the simple identifier name of a `TSTypeReference`, if applicable.
 * @param node - Type AST node.
 * @returns Referenced identifier name, or null.
 */
export function getIdentifierName(node: TSESTree.TypeNode): string | null {
  return node.type === AST_NODE_TYPES.TSTypeReference &&
    ASTUtils.isIdentifier(node.typeName)
    ? node.typeName.name
    : null;
}

/**
 * Extracts the element type node from array or `ReadonlyArray` AST annotations.
 * @param node - Type AST node.
 * @returns Element type AST node, or null.
 */
export function extractArrayElementType(
  node: TSESTree.TypeNode,
): TSESTree.TypeNode | null {
  if (node.type === AST_NODE_TYPES.TSArrayType) {
    return node.elementType;
  }
  if (
    node.type === AST_NODE_TYPES.TSTypeOperator &&
    node.operator === "readonly" &&
    node.typeAnnotation?.type === AST_NODE_TYPES.TSArrayType
  ) {
    return node.typeAnnotation.elementType;
  }
  if (
    node.type === AST_NODE_TYPES.TSTypeReference &&
    node.typeName.type === AST_NODE_TYPES.Identifier &&
    (node.typeName.name === "Array" || node.typeName.name === "ReadonlyArray")
  ) {
    return node.typeArguments?.params[0] ?? null;
  }
  return null;
}

/**
 * Checks whether a TypeScript type originates exclusively from default library declarations.
 * @param ctx - GraphQL field context.
 * @param type - TypeScript type to inspect.
 * @returns True when every declaration belongs to the TypeScript default library.
 */
export function isDefaultLibraryType(
  ctx: GraphqlFieldContext,
  type: ts.Type,
): boolean {
  if (!ctx.program) {
    return false;
  }
  const rawSym = type.aliasSymbol ?? type.symbol;
  const sym =
    rawSym && isSymbolFlagSet(rawSym, ts.SymbolFlags.Alias) && ctx.checker
      ? ctx.checker.getAliasedSymbol(rawSym)
      : rawSym;
  const declarations = sym?.getDeclarations();
  if (!declarations || declarations.length === 0) {
    return false;
  }
  return declarations.every(
    (decl) =>
      ctx.program?.isSourceFileDefaultLibrary(decl.getSourceFile()) ?? false,
  );
}

/**
 * Checks whether `type` is `any`, `unknown`, `never`, or `void`.
 * @param type - TypeScript type to test.
 * @returns True when `type` cannot inform GraphQL schema inference.
 */
export function isUnusableType(type: ts.Type): boolean {
  return isTypeFlagSet(
    type,
    ts.TypeFlags.Any |
      ts.TypeFlags.Unknown |
      ts.TypeFlags.Never |
      ts.TypeFlags.Void,
  );
}

/**
 * Checks whether any union member is the broad `number` primitive type.
 * @param type - TypeScript type.
 * @returns True when containing broad `number`.
 */
export function hasBroadNumberMember(type: ts.Type): boolean {
  return unionConstituents(type).some((member) =>
    isTypeFlagSet(member, ts.TypeFlags.Number),
  );
}

/**
 * Checks whether any union member carries TypeScript `EnumLike` flags.
 * @param type - TypeScript type.
 * @returns True when containing an enum-like constituent.
 */
export function hasEnumLikeMember(type: ts.Type): boolean {
  return unionConstituents(type).some((member) =>
    isTypeFlagSet(member, ts.TypeFlags.EnumLike),
  );
}

/**
 * Checks whether `type` has a class declaration symbol.
 * @param type - TypeScript type.
 * @returns True when `type.symbol` carries `ts.SymbolFlags.Class`.
 */
export function hasClassSymbol(type: ts.Type): boolean {
  return (
    type.symbol !== undefined &&
    isSymbolFlagSet(type.symbol, ts.SymbolFlags.Class)
  );
}

/**
 * Resolves the target symbol at a TypeScript AST node, following import aliases.
 * @param typeChecker - Active TypeScript type checker.
 * @param node - TypeScript AST node.
 * @returns Unaliased symbol, or undefined.
 */
export function resolveAliasedSymbol(
  typeChecker: ts.TypeChecker,
  node: ts.Node,
): ts.Symbol | undefined {
  const raw = typeChecker.getSymbolAtLocation(node);
  return raw && isSymbolFlagSet(raw, ts.SymbolFlags.Alias)
    ? typeChecker.getAliasedSymbol(raw)
    : raw;
}

/**
 * Checks whether a referenced type node has no runtime value symbol.
 * @param ctx - GraphQL field context.
 * @param node - Referenced AST node.
 * @returns True when the resolved symbol lacks a value declaration.
 */
export function isTypeOnlySymbol(
  ctx: GraphqlFieldContext,
  node?: TSESTree.Node,
): boolean {
  if (!node || !ctx.checker || !ctx.esTreeNodeToTSNodeMap) {
    return false;
  }
  const sym = resolveAliasedSymbol(
    ctx.checker,
    ctx.esTreeNodeToTSNodeMap.get(node),
  );
  return sym !== undefined && !isSymbolFlagSet(sym, ts.SymbolFlags.Value);
}
