import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { isSymbolFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import { resolveConstExpression } from "../structure/resolve-const-expression.js";
import {
  DATABASE_MODULE,
  extendsDatabaseClass,
  findImportedCallDecorator,
  isBoundImportedSymbol,
  type OptionalParserServices,
  resolveIdentifierVariable,
  typeInheritsDatabaseClass,
} from "./database.js";
import { findEnclosingPackage, getSymbolOriginName } from "./imports.js";

/**
 * Resolves the canonical class name referenced by an expression or qualified name.
 * @param node - Reference AST node (expression or type name).
 * @param source - ESLint source code.
 * @param services - Optional TypeScript parser services.
 * @returns Resolved class identifier name, or null.
 */
export function resolveReferencedClassName(
  node: TSESTree.Node,
  source: Readonly<SourceCode>,
  services: OptionalParserServices,
): string | null {
  if (services) {
    const tsNode = services.esTreeNodeToTSNodeMap.get(node);
    const symbol = services.checker.getTypeAtLocation(tsNode).getSymbol();
    const declaration = symbol?.getDeclarations()?.find(ts.isClassDeclaration);
    if (declaration?.name) {
      return declaration.name.text;
    }
  }
  if (node.type === AST_NODE_TYPES.Identifier) {
    const variable = ASTUtils.findVariable(source.getScope(node), node);
    if (!variable) {
      return node.name;
    }
    for (const def of variable.defs) {
      if (def.type === Scope.DefinitionType.ClassName) {
        return def.node.id?.name ?? null;
      }
      if (def.type === Scope.DefinitionType.ImportBinding) {
        const specifier = def.node;
        if (specifier.type === AST_NODE_TYPES.ImportSpecifier) {
          return specifier.imported.type === AST_NODE_TYPES.Identifier
            ? specifier.imported.name
            : specifier.imported.value;
        }
        if (specifier.type === AST_NODE_TYPES.ImportDefaultSpecifier) {
          return specifier.local.name;
        }
      }
    }
    return null;
  }
  if (
    node.type === AST_NODE_TYPES.MemberExpression &&
    node.object.type === AST_NODE_TYPES.Identifier
  ) {
    const variable = ASTUtils.findVariable(
      source.getScope(node.object),
      node.object,
    );
    if (
      !variable?.defs.some(
        (def) =>
          def.type === Scope.DefinitionType.ImportBinding &&
          def.node.type === AST_NODE_TYPES.ImportNamespaceSpecifier,
      )
    ) {
      return null;
    }
    return ASTUtils.getPropertyName(node, source.getScope(node));
  }
  if (
    node.type === AST_NODE_TYPES.TSQualifiedName &&
    node.left.type === AST_NODE_TYPES.Identifier
  ) {
    const variable = ASTUtils.findVariable(
      source.getScope(node.left),
      node.left,
    );
    if (
      !variable?.defs.some(
        (def) =>
          def.type === Scope.DefinitionType.ImportBinding &&
          def.node.type === AST_NODE_TYPES.ImportNamespaceSpecifier,
      )
    ) {
      return null;
    }
    return node.right.name;
  }
  return null;
}

/**
 * Resolves the canonical TypeScript symbol for a class expression or type node when available.
 * @param node - Reference AST node.
 * @param services - Optional TypeScript parser services.
 * @returns Canonical class `ts.Symbol`, or null when unavailable or non-class.
 */
export function resolveCanonicalClassSymbol(
  node: TSESTree.Node,
  services: OptionalParserServices,
): ts.Symbol | null {
  if (!services) {
    return null;
  }
  const { checker, esTreeNodeToTSNodeMap } = services;
  const tsNode = esTreeNodeToTSNodeMap.get(node);
  const typeSymbol = checker.getTypeAtLocation(tsNode).getSymbol();
  if (typeSymbol) {
    const resolved = isSymbolFlagSet(typeSymbol, ts.SymbolFlags.Alias)
      ? checker.getAliasedSymbol(typeSymbol)
      : typeSymbol;
    if (resolved.getDeclarations()?.some(ts.isClassLike)) {
      return resolved;
    }
  }
  let locSymbol = checker.getSymbolAtLocation(
    ts.isImportSpecifier(tsNode) || ts.isNamespaceImport(tsNode)
      ? tsNode.name
      : tsNode,
  );
  if (!locSymbol) {
    return null;
  }
  if (isSymbolFlagSet(locSymbol, ts.SymbolFlags.Alias)) {
    locSymbol = checker.getAliasedSymbol(locSymbol);
  }
  return locSymbol.getDeclarations()?.some(ts.isClassLike) ? locSymbol : null;
}

/**
 * Checks whether a property declaration belongs to a MikroORM EntityManager class or interface.
 * @param declaration - TypeScript declaration node for the invoked method.
 * @returns True when declared on a `@mikro-orm/*` `*EntityManager` type.
 */
export function isMikroOrmEntityManagerMethod(
  declaration: ts.Declaration,
): boolean {
  const parent = declaration.parent;
  if (!ts.isClassLike(parent) && !ts.isInterfaceDeclaration(parent)) {
    return false;
  }
  if (!parent.name?.text.endsWith("EntityManager")) {
    return false;
  }
  const pkg = findEnclosingPackage(declaration.getSourceFile().fileName);
  return Boolean(pkg?.name.startsWith("@mikro-orm/"));
}

/**
 * Checks whether a TypeScript AST decorator on a class refers to `@Repository`.
 * @param decorator - TypeScript decorator node.
 * @param sourceFile - Source file containing the decorated class.
 * @param checker - TypeScript type checker.
 * @param modules - Allowed package specifier(s) exporting `@Repository`.
 * @returns Matching decorator call expression, or null.
 */
export function findTsRepositoryDecoratorCall(
  decorator: ts.Decorator,
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
  modules: string | readonly string[] = DATABASE_MODULE,
): ts.CallExpression | null {
  if (!ts.isCallExpression(decorator.expression)) {
    return null;
  }
  const moduleList = typeof modules === "string" ? [modules] : modules;
  const callee = decorator.expression.expression;
  const symbol = checker.getSymbolAtLocation(callee);
  if (symbol) {
    const resolved = isSymbolFlagSet(symbol, ts.SymbolFlags.Alias)
      ? checker.getAliasedSymbol(symbol)
      : symbol;
    if (
      moduleList.some(
        (mod) => getSymbolOriginName(resolved, mod) === "Repository",
      )
    ) {
      return decorator.expression;
    }
  }

  for (const statement of sourceFile.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !moduleList.includes(statement.moduleSpecifier.text)
    ) {
      continue;
    }
    const bindings = statement.importClause?.namedBindings;
    if (!bindings) {
      continue;
    }
    if (
      ts.isNamedImports(bindings) &&
      ts.isIdentifier(callee) &&
      bindings.elements.some(
        (element) =>
          (element.propertyName ?? element.name).text === "Repository" &&
          element.name.text === callee.text,
      )
    ) {
      return decorator.expression;
    }
    if (
      ts.isNamespaceImport(bindings) &&
      ts.isPropertyAccessExpression(callee) &&
      ts.isIdentifier(callee.expression) &&
      callee.expression.text === bindings.name.text &&
      callee.name.text === "Repository"
    ) {
      return decorator.expression;
    }
  }
  return null;
}

/**
 * Checks whether an expression references an `EntityRepository` or `@Repository`-decorated class.
 * @param expr - Provider or class reference expression.
 * @param source - ESLint source code for the current file.
 * @param filename - Current file path.
 * @param services - Optional TypeScript parser services.
 * @param modules - Allowed package specifier(s) exporting `EntityRepository` / `Repository`.
 * @returns True when `expr` resolves to a repository class or `EntityRepository`.
 */
export function isRepositoryClassReference(
  expr: TSESTree.Expression,
  source: Readonly<SourceCode>,
  filename: string,
  services: OptionalParserServices,
  modules: string | readonly string[] = DATABASE_MODULE,
): boolean {
  const resolved = resolveConstExpression(expr, source);
  if (
    isBoundImportedSymbol(
      source,
      resolved,
      modules,
      "EntityRepository",
      filename,
    )
  ) {
    return true;
  }

  const variable = resolveIdentifierVariable(resolved, source);
  for (const def of variable?.defs ?? []) {
    if (def.type !== Scope.DefinitionType.ClassName) {
      continue;
    }
    if (
      findImportedCallDecorator(
        def.node,
        source,
        modules,
        "Repository",
        filename,
      ) ||
      extendsDatabaseClass(
        def.node.superClass,
        source,
        filename,
        services,
        "EntityRepository",
      )
    ) {
      return true;
    }
  }

  if (services) {
    const tsNode = services.esTreeNodeToTSNodeMap.get(resolved);
    const exprType = services.checker.getTypeAtLocation(tsNode);
    if (
      typeInheritsDatabaseClass(exprType, services.checker, "EntityRepository")
    ) {
      return true;
    }
    const classSym = resolveCanonicalClassSymbol(resolved, services);
    const classDecl = classSym?.getDeclarations()?.find(ts.isClassDeclaration);
    if (classDecl) {
      const declSource = classDecl.getSourceFile();
      const hasRepoDecorator = (ts.getDecorators(classDecl) ?? []).some(
        (dec) =>
          findTsRepositoryDecoratorCall(
            dec,
            declSource,
            services.checker,
            modules,
          ) !== null,
      );
      if (hasRepoDecorator) {
        return true;
      }
    }
  }

  return false;
}
