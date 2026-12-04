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
  type ClassLikeNode,
  collectLeafTypes,
  extendsDatabaseClass,
  findImportedCallDecorator,
  findTsRepositoryDecoratorCall,
  getOptionalParserServices,
  isBoundImportedSymbol,
  isMikroOrmEntityManagerMethod,
  REPOSITORY_DECORATOR_MODULES,
  resolveReferencedClassName,
  typeInheritsDatabaseClass,
} from "../utils/database.js";
import { findEnclosingPackage } from "../utils/imports.js";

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

const WRAPPER_TYPE_NAMES = new Set([
  "Array",
  "ReadonlyArray",
  "Set",
  "ReadonlySet",
  "Iterable",
  "Reference",
  "LoadedReference",
  "Ref",
]);

const programRepositoryMapCache = new WeakMap<
  ts.Program,
  Map<ts.Symbol, string>
>();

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
 * Checks whether a TypeScript type represents an object type.
 * @param type - TypeScript type to test.
 * @returns True when `type` carries `ts.TypeFlags.Object`.
 */
function isObjectType(type: ts.Type): type is ts.ObjectType {
  return isTypeFlagSet(type, ts.TypeFlags.Object);
}

/**
 * Resolves the canonical entity `ts.Symbol` from a constructor expression in `@Repository(Entity)`
 * or `em.<method>(Entity, ...)`.
 * @param node - TypeScript AST node representing an entity constructor expression.
 * @param checker - TypeScript type checker.
 * @returns Canonical entity class symbol when constructable, or null.
 */
function resolveConstructableEntitySymbol(
  node: ts.Node,
  checker: ts.TypeChecker,
): ts.Symbol | null {
  const exprType = checker.getTypeAtLocation(node);
  for (const leaf of collectLeafTypes(exprType)) {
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
    const signatures = leaf.getConstructSignatures();
    if (signatures.length === 0) {
      continue;
    }
    for (const signature of signatures) {
      const sym = signature.getReturnType().getSymbol();
      if (sym?.getDeclarations()?.some(ts.isClassLike)) {
        return isSymbolFlagSet(sym, ts.SymbolFlags.Alias)
          ? checker.getAliasedSymbol(sym)
          : sym;
      }
    }
  }

  let locSym = checker.getSymbolAtLocation(node);
  if (!locSym) {
    return null;
  }
  if (isSymbolFlagSet(locSym, ts.SymbolFlags.Alias)) {
    locSym = checker.getAliasedSymbol(locSym);
  }
  if (
    exprType.getConstructSignatures().length > 0 &&
    locSym.getDeclarations()?.some(ts.isClassLike)
  ) {
    return locSym;
  }
  return null;
}

/**
 * Resolves a repository-backed entity `ts.Symbol` from an entity instance, MikroORM wrapper
 * (`Loaded`, `Selected`, `Partial`, `Ref`), or collection (`Entity[]`, `Set<Entity>`) type.
 * @param type - Argument TypeScript type.
 * @param checker - TypeScript type checker.
 * @param repositoryByEntity - Repository lookup keyed by entity symbol.
 * @param contextNode - Call argument node for symbol type lookup.
 * @param visited - Visited types preventing recursive cycles.
 * @returns Matching repository-backed entity symbol, or null.
 */
function resolveEntityInstanceOrCollectionSymbol(
  type: ts.Type,
  checker: ts.TypeChecker,
  repositoryByEntity: ReadonlyMap<ts.Symbol, string>,
  contextNode: ts.Node,
  visited = new Set<ts.Type>(),
): ts.Symbol | null {
  if (visited.has(type)) {
    return null;
  }
  visited.add(type);

  for (const leaf of collectLeafTypes(type)) {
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

    const sym = leaf.getSymbol();
    if (sym) {
      const target = isSymbolFlagSet(sym, ts.SymbolFlags.Alias)
        ? checker.getAliasedSymbol(sym)
        : sym;
      if (repositoryByEntity.has(target)) {
        return target;
      }
    }

    if (checker.isArrayType(leaf) || checker.isTupleType(leaf)) {
      for (const argType of checker.getTypeArguments(
        leaf as ts.TypeReference,
      )) {
        const match = resolveEntityInstanceOrCollectionSymbol(
          argType,
          checker,
          repositoryByEntity,
          contextNode,
          visited,
        );
        if (match) {
          return match;
        }
      }
    }

    if (leaf.aliasTypeArguments?.length) {
      const match = resolveEntityInstanceOrCollectionSymbol(
        leaf.aliasTypeArguments[0],
        checker,
        repositoryByEntity,
        contextNode,
        visited,
      );
      if (match) {
        return match;
      }
    }

    if (
      sym &&
      WRAPPER_TYPE_NAMES.has(sym.name) &&
      isObjectType(leaf) &&
      (leaf.objectFlags & ts.ObjectFlags.Reference) !== 0
    ) {
      for (const argType of checker.getTypeArguments(
        leaf as ts.TypeReference,
      )) {
        const match = resolveEntityInstanceOrCollectionSymbol(
          argType,
          checker,
          repositoryByEntity,
          contextNode,
          visited,
        );
        if (match) {
          return match;
        }
      }
    }

    for (const prop of leaf.getProperties()) {
      if (
        !prop.name.includes("__loadedType") &&
        !prop.name.includes("__selectedType")
      ) {
        continue;
      }
      const propType = checker.getTypeOfSymbolAtLocation(prop, contextNode);
      const match = resolveEntityInstanceOrCollectionSymbol(
        propType,
        checker,
        repositoryByEntity,
        contextNode,
        visited,
      );
      if (match) {
        return match;
      }
    }
  }

  return null;
}

/**
 * Collects a map from entity class symbol to `@Repository(Entity)` class name across a `ts.Program`.
 * @param program - Active TypeScript program.
 * @param checker - TypeScript type checker.
 * @returns Map keyed by canonical entity `ts.Symbol`.
 */
function getProgramRepositoryMap(
  program: ts.Program,
  checker: ts.TypeChecker,
): Map<ts.Symbol, string> {
  const cached = programRepositoryMapCache.get(program);
  if (cached) {
    return cached;
  }

  const repositoryByEntity = new Map<ts.Symbol, string>();
  const scanStatements = (
    statements: readonly ts.Statement[],
    sourceFile: ts.SourceFile,
  ) => {
    for (const statement of statements) {
      if (ts.isClassDeclaration(statement) && statement.name) {
        const decorators = ts.getDecorators(statement) ?? [];
        for (const decorator of decorators) {
          const call = findTsRepositoryDecoratorCall(
            decorator,
            sourceFile,
            checker,
            REPOSITORY_DECORATOR_MODULES,
          );
          const entityArg = call?.arguments.at(0);
          if (!entityArg) {
            continue;
          }
          const entitySym = resolveConstructableEntitySymbol(
            entityArg,
            checker,
          );
          if (entitySym && !repositoryByEntity.has(entitySym)) {
            repositoryByEntity.set(entitySym, statement.name.text);
          }
        }
      } else if (
        ts.isModuleDeclaration(statement) &&
        statement.body &&
        ts.isModuleBlock(statement.body)
      ) {
        scanStatements(statement.body.statements, sourceFile);
      }
    }
  };

  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) {
      continue;
    }
    scanStatements(sourceFile.statements, sourceFile);
  }

  programRepositoryMapCache.set(program, repositoryByEntity);
  return repositoryByEntity;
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
  classNode: ClassLikeNode,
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
    const classNode: ClassLikeNode = current;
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

export default createRule<[], "preferRepository">({
  name: "database-prefer-repository",
  meta: {
    type: "problem",
    docs: {
      description:
        "disallow calling EntityManager methods directly for entities that have a @Repository class when the repository provides the method",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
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
    if (repositoryByEntity.size === 0) {
      return {};
    }

    return {
      CallExpression(node) {
        if (
          node.callee.type !== AST_NODE_TYPES.MemberExpression ||
          node.callee.computed
        ) {
          return;
        }
        const method = ASTUtils.getPropertyName(
          node.callee,
          source.getScope(node.callee),
        );
        if (!method || !ALL_RESTRICTED_EM_METHODS.has(method)) {
          return;
        }
        const arg0 = node.arguments.at(0);
        if (!arg0 || arg0.type === AST_NODE_TYPES.SpreadElement) {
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
          return;
        }
        const repositoryName = repositoryByEntity.get(entitySym);
        if (!repositoryName) {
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
