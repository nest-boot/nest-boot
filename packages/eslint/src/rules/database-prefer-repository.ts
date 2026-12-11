import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { isSymbolFlagSet, isTypeFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import { createRule } from "../utils/createRule.js";
import {
  type ClassNode,
  collectLeafTypes,
  extendsDatabaseClass,
  findImportedCallDecorator,
  getOptionalParserServices,
  isBoundImportedSymbol,
  REPOSITORY_DECORATOR_MODULES,
  typeInheritsDatabaseClass,
} from "../utils/database.js";
import { isMikroOrmEntityManagerMethod } from "../utils/database-repository.js";
import { findEnclosingPackage } from "../utils/imports.js";

const restrictedMethods = new Set([
  "assign",
  "canPopulate",
  "count",
  "countBy",
  "create",
  "createQueryBuilder",
  "execute",
  "find",
  "findAll",
  "findAndCount",
  "findByCursor",
  "findOne",
  "findOneOrFail",
  "getReference",
  "insert",
  "insertMany",
  "map",
  "merge",
  "nativeDelete",
  "nativeInsert",
  "nativeInsertMany",
  "nativeUpdate",
  "populate",
  "qb",
  "stream",
  "upsert",
  "upsertMany",
]);

/**
 * Checks whether a file path is a unit/integration/E2E/type test or `.repository.*` file.
 * @param filename - Normalized ESLint file path.
 * @returns True when direct EntityManager access should be ignored.
 */
function isIgnoredTargetFile(filename: string): boolean {
  const normalized = filename.replaceAll("\\", "/");
  return (
    /(?:^|\/)test\//.test(normalized) ||
    /\.(?:repository|spec|test|spec-d)\.[cm]?[jt]sx?$/.test(normalized)
  );
}

/**
 * Checks whether a class implements MikroORM's `EventSubscriber` interface.
 * @param classNode - Class AST node.
 * @param source - ESLint source code.
 * @param filename - Current file path.
 * @param services - Non-null TypeScript parser services.
 * @returns True when implementing `@mikro-orm/*` `EventSubscriber`.
 */
function implementsMikroOrmSubscriber(
  classNode: ClassNode,
  source: Readonly<TSESLint.SourceCode>,
  filename: string,
  services: NonNullable<ReturnType<typeof getOptionalParserServices>>,
): boolean {
  for (const clause of classNode.implements ?? []) {
    if (
      isBoundImportedSymbol(
        source,
        clause.expression,
        "@mikro-orm/core",
        "EventSubscriber",
        filename,
      )
    ) {
      return true;
    }
    const tsExpr = services.esTreeNodeToTSNodeMap.get(clause.expression);
    const rawSym =
      services.checker.getTypeAtLocation(tsExpr).getSymbol() ??
      services.checker.getSymbolAtLocation(tsExpr);
    const sym =
      rawSym && isSymbolFlagSet(rawSym, ts.SymbolFlags.Alias)
        ? services.checker.getAliasedSymbol(rawSym)
        : rawSym;
    if (
      sym?.name === "EventSubscriber" &&
      sym
        .getDeclarations()
        ?.some((decl) =>
          findEnclosingPackage(decl.getSourceFile().fileName)?.name.startsWith(
            "@mikro-orm/",
          ),
        )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether `node` resides inside an `EntityRepository` subclass, `@Repository`-decorated
 * class, or MikroORM `EventSubscriber` class.
 * @param node - Call expression AST node.
 * @param source - ESLint source code.
 * @param filename - Current file path.
 * @param services - Non-null TypeScript parser services.
 * @returns True when enclosed by a repository or event subscriber class definition.
 */
function isInsideRepositoryOrSubscriberClass(
  node: TSESTree.CallExpression,
  source: Readonly<TSESLint.SourceCode>,
  filename: string,
  services: NonNullable<ReturnType<typeof getOptionalParserServices>>,
): boolean {
  for (
    let current: TSESTree.Node | undefined = node.parent;
    current;
    current = current.parent
  ) {
    if (
      current.type !== AST_NODE_TYPES.ClassDeclaration &&
      current.type !== AST_NODE_TYPES.ClassExpression
    ) {
      continue;
    }
    const classNode: ClassNode = current;
    if (
      findImportedCallDecorator(
        classNode,
        source,
        REPOSITORY_DECORATOR_MODULES,
        "Repository",
        filename,
      ) ||
      implementsMikroOrmSubscriber(classNode, source, filename, services)
    ) {
      return true;
    }
    if (
      classNode.superClass &&
      extendsDatabaseClass(
        classNode.superClass,
        source,
        filename,
        services,
        "EntityRepository",
      )
    ) {
      return true;
    }
    const tsClass = services.esTreeNodeToTSNodeMap.get(classNode);
    const classType = services.checker.getTypeAtLocation(tsClass);
    if (
      typeInheritsDatabaseClass(classType, services.checker, "EntityRepository")
    ) {
      return true;
    }
  }
  return false;
}

export default createRule<[], "requireRepository">({
  name: "database-prefer-repository",
  meta: {
    type: "problem",
    docs: {
      description:
        "require repositories for entity access outside persistence implementations",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      requireRepository:
        "Direct EntityManager.{{method}}() bypasses the repository layer. Use the entity repository in its service, or call the owning service.",
    },
  },
  create(context) {
    if (isIgnoredTargetFile(context.filename)) {
      return {};
    }

    const source = context.sourceCode;
    const services = getOptionalParserServices(source);
    if (!services) {
      return {};
    }

    return {
      CallExpression(node) {
        if (node.callee.type !== AST_NODE_TYPES.MemberExpression) {
          return;
        }
        const method = ASTUtils.getPropertyName(
          node.callee,
          source.getScope(node.callee),
        );
        if (!method || !restrictedMethods.has(method)) {
          return;
        }
        const objectType = services.checker.getTypeAtLocation(
          services.esTreeNodeToTSNodeMap.get(node.callee.object),
        );
        const isEntityManagerCall = collectLeafTypes(objectType).some(
          (leaf) => {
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
              return false;
            }
            const prop = services.checker
              .getApparentType(leaf)
              .getProperty(method);
            return Boolean(
              prop?.getDeclarations()?.some(isMikroOrmEntityManagerMethod),
            );
          },
        );
        if (
          isEntityManagerCall &&
          !isInsideRepositoryOrSubscriberClass(
            node,
            source,
            context.filename,
            services,
          )
        ) {
          context.report({
            node: node.callee.property,
            messageId: "requireRepository",
            data: { method },
          });
        }
      },
    };
  },
});
