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
import {
  isMikroOrmEntityManagerMethod,
  resolveReferencedClassName,
} from "../utils/database-repository.js";
import { findEnclosingPackage } from "../utils/imports.js";
import {
  getProgramRepositoryMap,
  resolveConstructableEntitySymbol,
  resolveEntityInstanceOrCollectionSymbol,
} from "./database-prefer-repository/entity-repository-map.js";

const EM_CONSTRUCTOR_ENTITY_METHODS = new Set([
  "find",
  "findOne",
  "findOneOrFail",
  "findAll",
  "findAndCount",
  "findByCursor",
  "stream",
  "count",
  "countBy",
  "nativeUpdate",
  "nativeDelete",
  "map",
  "getReference",
  "canPopulate",
  "create",
  "createQueryBuilder",
  "qb",
]);

const EM_DUAL_ENTITY_METHODS = new Set([
  "insert",
  "insertMany",
  "upsert",
  "upsertMany",
  "merge",
  "nativeInsert",
  "nativeInsertMany",
]);

const EM_INSTANCE_ENTITY_METHODS = new Set(["assign", "populate"]);

const ALL_RESTRICTED_EM_METHODS = new Set([
  ...EM_CONSTRUCTOR_ENTITY_METHODS,
  ...EM_DUAL_ENTITY_METHODS,
  ...EM_INSTANCE_ENTITY_METHODS,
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

export default createRule<[], "preferRepository" | "requireRepository">({
  name: "database-prefer-repository",
  meta: {
    type: "problem",
    docs: {
      description:
        "require services to use repositories for entity access and prefer existing entity repositories elsewhere",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      requireRepository:
        'Move "EntityManager.{{method}}" out of the service. Inject a repository for the entity or call its owning domain service. Keep transactions and unit-of-work operations on EntityManager.',
      preferRepository:
        'Use repository "{{repositoryName}}" (or its domain service) instead of calling "EntityManager.{{method}}" for "{{entityName}}" directly.',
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

    const repositoryByEntity = getProgramRepositoryMap(
      services.program,
      services.checker,
    );
    const serviceFile = /\.service\.[cm]?[jt]sx?$/.test(context.filename);

    return {
      CallExpression(node) {
        if (node.callee.type !== AST_NODE_TYPES.MemberExpression) {
          return;
        }
        const method = ASTUtils.getPropertyName(
          node.callee,
          source.getScope(node.callee),
        );
        if (
          !method ||
          !(ALL_RESTRICTED_EM_METHODS.has(method) || method === "execute")
        ) {
          return;
        }
        const arg0 = node.arguments.at(0);
        const inService =
          serviceFile ||
          source
            .getAncestors(node)
            .some(
              (ancestor) =>
                (ancestor.type === AST_NODE_TYPES.ClassDeclaration ||
                  ancestor.type === AST_NODE_TYPES.ClassExpression) &&
                ancestor.id?.name.endsWith("Service"),
            );
        if (
          (!inService &&
            (repositoryByEntity.size === 0 || method === "execute")) ||
          !arg0
        ) {
          return;
        }
        if (
          isInsideRepositoryOrSubscriberClass(
            node,
            source,
            context.filename,
            services,
          )
        ) {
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
        if (!isEntityManagerCall) {
          return;
        }

        const property = node.callee.property;
        const reportMissingRepository = () => {
          if (inService) {
            context.report({
              node: property,
              messageId: "requireRepository",
              data: { method },
            });
          }
        };
        if (
          arg0.type === AST_NODE_TYPES.SpreadElement ||
          method === "execute"
        ) {
          reportMissingRepository();
          return;
        }
        const tsArg0 = services.esTreeNodeToTSNodeMap.get(arg0);
        const arg0Type = services.checker.getTypeAtLocation(tsArg0);

        let entitySym: ts.Symbol | null = null;
        let entityName: string | null = null;

        if (EM_CONSTRUCTOR_ENTITY_METHODS.has(method)) {
          entitySym = resolveConstructableEntitySymbol(
            tsArg0,
            services.checker,
          );
          if (entitySym) {
            entityName =
              resolveReferencedClassName(arg0, source, services) ??
              entitySym.name;
          }
        } else if (EM_DUAL_ENTITY_METHODS.has(method)) {
          const ctorSym = resolveConstructableEntitySymbol(
            tsArg0,
            services.checker,
          );
          if (ctorSym) {
            entitySym = ctorSym;
            entityName =
              resolveReferencedClassName(arg0, source, services) ??
              ctorSym.name;
          } else {
            entitySym = resolveEntityInstanceOrCollectionSymbol(
              arg0Type,
              services.checker,
              repositoryByEntity,
              tsArg0,
            );
            entityName = entitySym?.name ?? null;
          }
        } else if (EM_INSTANCE_ENTITY_METHODS.has(method)) {
          entitySym = resolveEntityInstanceOrCollectionSymbol(
            arg0Type,
            services.checker,
            repositoryByEntity,
            tsArg0,
          );
          entityName = entitySym?.name ?? null;
        }

        if (!entitySym || !entityName) {
          reportMissingRepository();
          return;
        }
        const repositoryName = repositoryByEntity.get(entitySym);
        if (!repositoryName) {
          reportMissingRepository();
          return;
        }

        context.report({
          node: node.callee.property,
          messageId: "preferRepository",
          data: {
            method,
            entityName,
            repositoryName,
          },
        });
      },
    };
  },
});
