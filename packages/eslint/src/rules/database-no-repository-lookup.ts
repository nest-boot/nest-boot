import {
  AST_NODE_TYPES,
  ASTUtils,
  ESLintUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope } from "@typescript-eslint/utils/ts-eslint";
import {
  intersectionConstituents,
  isIntersectionType,
  isSymbolFlagSet,
  isTypeFlagSet,
  unionConstituents,
} from "ts-api-utils";
import * as ts from "typescript";

import { createRule } from "../utils/createRule.js";
import {
  findEnclosingPackage,
  getImportedName,
  getSymbolOriginName,
} from "../utils/imports.js";

const targetModules = ["@mikro-orm/nestjs", "@nest-boot/database"] as const;
const forbiddenSymbols = new Set(["InjectRepository", "getRepositoryToken"]);
const forbiddenMethods = new Set(["getRepository", "repo"]);

/**
 * Collects leaf constituent types across nested unions and intersections.
 * @param type - TypeScript type to flatten.
 * @returns Leaf constituent types.
 */
function collectLeafTypes(type: ts.Type): ts.Type[] {
  if (type.isUnion()) {
    return unionConstituents(type).flatMap(collectLeafTypes);
  }
  if (isIntersectionType(type)) {
    return intersectionConstituents(type).flatMap(collectLeafTypes);
  }
  return [type];
}

/**
 * Checks whether a property declaration belongs to a MikroORM EntityManager class or interface.
 * @param declaration - TypeScript declaration node for the invoked method.
 * @returns True when declared on a `@mikro-orm/*` `*EntityManager` type.
 */
function isMikroOrmEntityManagerMethod(declaration: ts.Declaration): boolean {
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
 * Extracts the string name of an identifier or string literal node.
 * @param node - AST node representing an identifier or string literal.
 * @returns The identifier or literal name, or null for unsupported nodes.
 */
function getNameFromIdentifierOrLiteral(node: TSESTree.Node): string | null {
  if (ASTUtils.isIdentifier(node)) {
    return node.name;
  }
  if (node.type === AST_NODE_TYPES.Literal && typeof node.value === "string") {
    return node.value;
  }
  return null;
}

export default createRule<[], "noRepositoryToken" | "noGetRepository">({
  name: "database-no-repository-lookup",
  meta: {
    type: "problem",
    docs: {
      description:
        "disallow @InjectRepository, getRepositoryToken, and EntityManager.getRepository() in favor of custom repository classes",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      noRepositoryToken:
        'Inject a custom EntityRepository class directly instead of using "{{name}}".',
      noGetRepository:
        'Inject a custom EntityRepository class instead of calling "EntityManager.{{method}}()".',
    },
  },
  create(context) {
    const source = context.sourceCode;
    const parserServices = source.parserServices?.esTreeNodeToTSNodeMap
      ? ESLintUtils.getParserServices(context, true)
      : null;
    const checker = parserServices?.program?.getTypeChecker() ?? null;

    /**
     * Resolves the canonical symbol name when its origin belongs to a target module.
     * @param node - AST node whose TypeScript symbol should be inspected.
     * @returns Canonical symbol name when declared in a target module, or null.
     */
    function resolveTargetSymbolName(node: TSESTree.Node): string | null {
      if (!parserServices || !checker) {
        return null;
      }
      try {
        const tsNode = parserServices.esTreeNodeToTSNodeMap.get(node);
        let sym = checker.getSymbolAtLocation(
          ts.isImportSpecifier(tsNode) || ts.isNamespaceImport(tsNode)
            ? tsNode.name
            : tsNode,
        );
        if (!sym) {
          return null;
        }
        if (isSymbolFlagSet(sym, ts.SymbolFlags.Alias)) {
          sym = checker.getAliasedSymbol(sym);
        }
        return getSymbolOriginName(sym, targetModules);
      } catch {
        return null;
      }
    }

    /**
     * Checks whether a variable resolves to a namespace import from a target module.
     * @param identifier - Identifier referencing a local binding.
     * @returns True when bound to an `import * as ns` declaration from a target module.
     */
    function isNamespaceImportFromTarget(
      identifier: TSESTree.Identifier,
    ): boolean {
      const variable = ASTUtils.findVariable(
        source.getScope(identifier),
        identifier,
      );
      if (!variable) {
        return false;
      }
      return variable.defs.some((def) => {
        if (
          def.type !== Scope.DefinitionType.ImportBinding ||
          def.node.type !== AST_NODE_TYPES.ImportNamespaceSpecifier ||
          def.parent.type !== AST_NODE_TYPES.ImportDeclaration
        ) {
          return false;
        }
        if (
          (targetModules as readonly string[]).includes(def.parent.source.value)
        ) {
          return true;
        }
        return false;
      });
    }

    return {
      ImportDeclaration(node) {
        const isDirectTarget = (targetModules as readonly string[]).includes(
          node.source.value,
        );
        for (const specifier of node.specifiers) {
          if (specifier.type !== AST_NODE_TYPES.ImportSpecifier) {
            continue;
          }
          const directName = isDirectTarget
            ? getNameFromIdentifierOrLiteral(specifier.imported)
            : null;
          const resolvedName = directName ?? resolveTargetSymbolName(specifier);
          if (resolvedName && forbiddenSymbols.has(resolvedName)) {
            context.report({
              node: specifier,
              messageId: "noRepositoryToken",
              data: { name: resolvedName },
            });
          }
        }
      },

      ExportNamedDeclaration(node) {
        if (!node.source) {
          return;
        }
        const isDirectTarget = (targetModules as readonly string[]).includes(
          node.source.value,
        );
        for (const specifier of node.specifiers) {
          const directName = isDirectTarget
            ? getNameFromIdentifierOrLiteral(specifier.local)
            : null;
          const resolvedName =
            directName ?? resolveTargetSymbolName(specifier.local);
          if (resolvedName && forbiddenSymbols.has(resolvedName)) {
            context.report({
              node: specifier,
              messageId: "noRepositoryToken",
              data: { name: resolvedName },
            });
          }
        }
      },

      MemberExpression(node) {
        if (!ASTUtils.isIdentifier(node.object)) {
          return;
        }
        const importedName = getImportedName(
          source,
          targetModules,
          node,
          context.filename,
        );
        if (importedName && forbiddenSymbols.has(importedName)) {
          context.report({
            node: node.property,
            messageId: "noRepositoryToken",
            data: { name: importedName },
          });
        }
      },

      TSQualifiedName(node) {
        if (!ASTUtils.isIdentifier(node.left)) {
          return;
        }
        const importedName = getImportedName(
          source,
          targetModules,
          node,
          context.filename,
        );
        if (importedName && forbiddenSymbols.has(importedName)) {
          context.report({
            node: node.right,
            messageId: "noRepositoryToken",
            data: { name: importedName },
          });
        }
      },

      VariableDeclarator(node) {
        if (
          node.id.type !== AST_NODE_TYPES.ObjectPattern ||
          !node.init ||
          !ASTUtils.isIdentifier(node.init)
        ) {
          return;
        }
        const isDirectNamespace = isNamespaceImportFromTarget(node.init);
        for (const property of node.id.properties) {
          if (property.type !== AST_NODE_TYPES.Property) {
            continue;
          }
          const propName = ASTUtils.getPropertyName(
            property,
            source.getScope(property),
          );
          if (!propName || !forbiddenSymbols.has(propName)) {
            continue;
          }
          if (
            isDirectNamespace ||
            resolveTargetSymbolName(property.value) === propName
          ) {
            context.report({
              node: property,
              messageId: "noRepositoryToken",
              data: { name: propName },
            });
          }
        }
      },

      TSImportType(node) {
        if (!node.qualifier) {
          return;
        }
        const isDirectTarget = (targetModules as readonly string[]).includes(
          node.source.value,
        );
        const directName =
          isDirectTarget && node.qualifier.type === AST_NODE_TYPES.Identifier
            ? node.qualifier.name
            : null;
        const resolvedName =
          directName ??
          resolveTargetSymbolName(
            node.qualifier.type === AST_NODE_TYPES.TSQualifiedName
              ? node.qualifier.right
              : node.qualifier,
          );
        if (resolvedName && forbiddenSymbols.has(resolvedName)) {
          context.report({
            node: node.qualifier,
            messageId: "noRepositoryToken",
            data: { name: resolvedName },
          });
        }
      },

      CallExpression(node) {
        if (
          node.callee.type !== AST_NODE_TYPES.MemberExpression ||
          !parserServices ||
          !checker
        ) {
          return;
        }
        const method = ASTUtils.getPropertyName(
          node.callee,
          source.getScope(node.callee),
        );
        if (!method || !forbiddenMethods.has(method)) {
          return;
        }
        const objectType = checker.getTypeAtLocation(
          parserServices.esTreeNodeToTSNodeMap.get(node.callee.object),
        );
        for (const leaf of collectLeafTypes(objectType)) {
          if (
            isTypeFlagSet(
              leaf,
              ts.TypeFlags.Any |
                ts.TypeFlags.Unknown |
                ts.TypeFlags.Null |
                ts.TypeFlags.Undefined |
                ts.TypeFlags.Void |
                ts.TypeFlags.Never,
            )
          ) {
            continue;
          }
          const prop = checker.getApparentType(leaf).getProperty(method);
          if (prop?.getDeclarations()?.some(isMikroOrmEntityManagerMethod)) {
            context.report({
              node: node.callee.property,
              messageId: "noGetRepository",
              data: { method },
            });
            return;
          }
        }
      },
    };
  },
});
