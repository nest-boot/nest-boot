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
  isMikroOrmEntityManagerMethod,
  REPOSITORY_DECORATOR_MODULES,
  resolveReferencedClassName,
  typeInheritsDatabaseClass,
} from "../utils/database.js";

const EM_ENTITY_QUERY_METHODS = new Set([
  "find",
  "findOne",
  "findOneOrFail",
  "findAll",
  "findAndCount",
  "findByCursor",
  "stream",
  "count",
  "countBy",
  "insert",
  "insertMany",
  "upsert",
  "upsertMany",
  "nativeInsert",
  "nativeInsertMany",
  "nativeUpdate",
  "nativeDelete",
  "createQueryBuilder",
  "qb",
]);

const programRepositoryMapCache = new WeakMap<
  ts.Program,
  Map<ts.Symbol, string>
>();

/**
 * Checks whether a file path is a unit/integration/E2E/type test or `.repository.*` file.
 * @param filename - Normalized ESLint file path.
 * @returns True when direct EntityManager queries should be ignored.
 */
function isIgnoredTargetFile(filename: string): boolean {
  const normalized = filename.replaceAll("\\", "/");
  return (
    /(?:^|\/)test\//.test(normalized) ||
    /\.(?:repository|spec|test|spec-d)\.[cm]?[jt]sx?$/.test(normalized)
  );
}

/**
 * Resolves the canonical entity `ts.Symbol` from a constructor expression in `@Repository(Entity)`
 * or `em.find*(Entity, ...)`.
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
 * Checks whether `node` resides inside an `EntityRepository` subclass or `@Repository`-decorated class.
 * @param node - Call expression AST node.
 * @param source - ESLint source code.
 * @param filename - Current file path.
 * @param services - Non-null TypeScript parser services.
 * @returns True when enclosed by a repository class definition.
 */
function isInsideRepositoryClass(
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
      )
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
        "disallow direct EntityManager queries on entities that have a @Repository class",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      preferRepository:
        'Use repository "{{repositoryName}}" (or its domain service) instead of calling "EntityManager.{{method}}({{entityName}}, ...)" directly.',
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
        if (!method || !EM_ENTITY_QUERY_METHODS.has(method)) {
          return;
        }
        const arg0 = node.arguments.at(0);
        if (!arg0 || arg0.type === AST_NODE_TYPES.SpreadElement) {
          return;
        }
        if (isInsideRepositoryClass(node, source, context.filename, services)) {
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
        const entitySym = resolveConstructableEntitySymbol(
          tsArg0,
          services.checker,
        );
        if (!entitySym) {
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
            entityName:
              resolveReferencedClassName(arg0, source, services) ??
              entitySym.name,
            repositoryName,
          },
        });
      },
    };
  },
});
