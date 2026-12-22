import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { isSymbolFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import type { OptionalParserServices } from "./database.js";
import { findEnclosingPackage } from "./imports.js";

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
 * Identifies the MikroORM class or interface that declares a method.
 * @param declaration - Resolved method declaration.
 * @returns The owner name for MikroORM methods.
 */
export function mikroOrmMethodOwner(
  declaration: ts.Declaration | undefined,
): string | undefined {
  const owner = declaration?.parent;
  if (!owner || !(ts.isClassLike(owner) || ts.isInterfaceDeclaration(owner))) {
    return undefined;
  }
  const pkg = findEnclosingPackage(owner.getSourceFile().fileName);
  return pkg?.name.startsWith("@mikro-orm/") ? owner.name?.text : undefined;
}

/**
 * Checks whether a property declaration belongs to a MikroORM EntityManager class or interface.
 * @param declaration - TypeScript declaration node for the invoked method.
 * @returns True when declared on a `@mikro-orm/*` `*EntityManager` type.
 */
export function isMikroOrmEntityManagerMethod(
  declaration: ts.Declaration,
): boolean {
  return mikroOrmMethodOwner(declaration)?.endsWith("EntityManager") ?? false;
}
