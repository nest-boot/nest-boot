import { isSymbolFlagSet, isTypeFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import {
  collectLeafTypes,
  REPOSITORY_DECORATOR_MODULES,
} from "../../utils/database.js";
import { findTsRepositoryDecoratorCall } from "../../utils/database-repository.js";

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
export function resolveConstructableEntitySymbol(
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
export function resolveEntityInstanceOrCollectionSymbol(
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
export function getProgramRepositoryMap(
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
