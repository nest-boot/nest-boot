import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";
import {
  intersectionConstituents,
  isIntersectionType,
  isSymbolFlagSet,
  isTypeFlagSet,
  unionConstituents,
} from "ts-api-utils";
import * as ts from "typescript";

import { resolveConstExpression } from "../structure/resolve-const-expression.js";
import {
  findEnclosingPackage,
  getImportedName,
  getSymbolOriginName,
} from "./imports.js";

/** Package specifier exporting `@nest-boot/database` base classes and decorators. */
export const DATABASE_MODULE = "@nest-boot/database";

/** Package specifiers exporting MikroORM entity decorators. */
export const ENTITY_DECORATOR_MODULES = [
  "@mikro-orm/core",
  "@mikro-orm/decorators/legacy",
  "@mikro-orm/decorators/es",
] as const;

/** Package specifiers exporting MikroORM `@Repository` decorators. */
export const REPOSITORY_DECORATOR_MODULES = [
  DATABASE_MODULE,
  ...ENTITY_DECORATOR_MODULES,
] as const;

/** Class AST node union supported by database lint rules. */
export type ClassLikeNode =
  TSESTree.ClassDeclaration | TSESTree.ClassExpression;

/** TypeScript parser services with optional program access. */
export type OptionalParserServices = ReturnType<
  typeof getOptionalParserServices
>;

/**
 * Retrieves TypeScript parser services when full type information is available.
 * @param source - ESLint source code for the current file.
 * @returns Parser services and type checker, or null without TypeScript services.
 */
export function getOptionalParserServices(source: Readonly<SourceCode>): {
  checker: ts.TypeChecker;
  esTreeNodeToTSNodeMap: NonNullable<
    SourceCode["parserServices"]
  >["esTreeNodeToTSNodeMap"] &
    object;
  program: ts.Program;
} | null {
  const services = source.parserServices;
  const program = services?.program;
  const nodeMap = services?.esTreeNodeToTSNodeMap;
  if (!program || !nodeMap) {
    return null;
  }
  return {
    checker: program.getTypeChecker(),
    esTreeNodeToTSNodeMap: nodeMap,
    program,
  };
}

/**
 * Collects leaf constituent types across nested unions and intersections.
 * @param type - TypeScript type to flatten.
 * @returns Leaf constituent types.
 */
export function collectLeafTypes(type: ts.Type): ts.Type[] {
  if (type.isUnion()) {
    return unionConstituents(type).flatMap(collectLeafTypes);
  }
  if (isIntersectionType(type)) {
    return intersectionConstituents(type).flatMap(collectLeafTypes);
  }
  return [type];
}

/**
 * Checks whether an identifier or namespace member has an in-scope variable binding.
 * @param source - ESLint source code for scope lookup.
 * @param node - Reference AST node.
 * @returns True when the root identifier is explicitly declared or imported.
 */
function hasScopeBinding(
  source: Readonly<SourceCode>,
  node: TSESTree.Node,
): boolean {
  let target: TSESTree.Identifier | null = null;
  if (ASTUtils.isIdentifier(node)) {
    target = node;
  } else if (
    node.type === AST_NODE_TYPES.MemberExpression &&
    ASTUtils.isIdentifier(node.object)
  ) {
    target = node.object;
  } else if (
    node.type === AST_NODE_TYPES.TSQualifiedName &&
    ASTUtils.isIdentifier(node.left)
  ) {
    target = node.left;
  }
  if (!target) {
    return false;
  }
  return (
    (ASTUtils.findVariable(source.getScope(target), target)?.defs.length ?? 0) >
    0
  );
}

/**
 * Resolves an explicitly imported symbol name from `modules`, ignoring unbound globals.
 * @param source - ESLint source code for scope lookup.
 * @param node - AST node referencing an imported value or type.
 * @param modules - Allowed module specifier(s).
 * @param expectedName - Exported symbol name to match.
 * @param filename - Optional current file path.
 * @returns True when `node` resolves to `expectedName` from `modules`.
 */
export function isBoundImportedSymbol(
  source: Readonly<SourceCode>,
  node: TSESTree.Node,
  modules: string | readonly string[],
  expectedName: string,
  filename?: string,
): boolean {
  return (
    hasScopeBinding(source, node) &&
    getImportedName(source, modules, node, filename) === expectedName
  );
}

/**
 * Strips TypeScript wrapper expressions from a heritage or provider expression.
 * @param node - AST expression to unwrap.
 * @returns Innermost non-wrapper AST expression.
 */
export function unwrapExpression(
  node: TSESTree.Expression,
): TSESTree.Expression {
  let current = node;
  for (;;) {
    if (
      current.type === AST_NODE_TYPES.TSAsExpression ||
      current.type === AST_NODE_TYPES.TSTypeAssertion ||
      current.type === AST_NODE_TYPES.TSNonNullExpression ||
      current.type === AST_NODE_TYPES.TSSatisfiesExpression ||
      current.type === AST_NODE_TYPES.TSInstantiationExpression
    ) {
      current = current.expression;
      continue;
    }
    return current;
  }
}

/**
 * Checks whether a class node defines `expectedName` inside `@nest-boot/database` itself.
 * @param node - Class declaration or expression being inspected.
 * @param filename - Current file path.
 * @param expectedName - Target database base class name.
 * @returns True when inspecting the base class definition itself.
 */
export function isOwnDatabaseClass(
  node: ClassLikeNode,
  filename: string,
  expectedName: string,
): boolean {
  return (
    node.id?.name === expectedName &&
    findEnclosingPackage(filename)?.name === DATABASE_MODULE
  );
}

/**
 * Checks whether `superClass` derives directly or through a mixin call from a function parameter.
 * @param superClass - Class heritage expression.
 * @param source - ESLint source code for scope lookup.
 * @returns True when the root base class comes from a function parameter.
 */
export function isParameterDerivedSuperClass(
  superClass: TSESTree.Expression,
  source: Readonly<SourceCode>,
): boolean {
  const unwrapped = unwrapExpression(superClass);
  if (unwrapped.type === AST_NODE_TYPES.CallExpression) {
    const firstArg = unwrapped.arguments.at(0);
    if (firstArg && firstArg.type !== AST_NODE_TYPES.SpreadElement) {
      return isParameterDerivedSuperClass(firstArg, source);
    }
    return false;
  }
  if (!ASTUtils.isIdentifier(unwrapped)) {
    return false;
  }
  const variable = ASTUtils.findVariable(source.getScope(unwrapped), unwrapped);
  return (
    variable?.defs.some((def) => def.type === Scope.DefinitionType.Parameter) ??
    false
  );
}

/**
 * Checks whether a TypeScript symbol belongs to `expectedName` in `@nest-boot/database`.
 * @param symbol - TypeScript symbol to inspect.
 * @param checker - TypeScript type checker.
 * @param expectedName - Canonical exported name to match.
 * @returns True when the resolved symbol originates from `@nest-boot/database`.
 */
function isDatabaseSymbol(
  symbol: ts.Symbol | undefined,
  checker: ts.TypeChecker,
  expectedName: string,
): boolean {
  if (!symbol) {
    return false;
  }
  const target = isSymbolFlagSet(symbol, ts.SymbolFlags.Alias)
    ? checker.getAliasedSymbol(symbol)
    : symbol;
  return getSymbolOriginName(target, DATABASE_MODULE) === expectedName;
}

/**
 * Traverses TypeScript instance/constructor types to detect inheritance from `expectedName`.
 * @param type - Root TypeScript type.
 * @param checker - TypeScript type checker.
 * @param expectedName - Base class name in `@nest-boot/database`.
 * @param visited - Visited types preventing cycles.
 * @returns True when any base class or construct return constituent matches `expectedName`.
 */
export function typeInheritsDatabaseClass(
  type: ts.Type,
  checker: ts.TypeChecker,
  expectedName: string,
  visited = new Set<ts.Type>(),
): boolean {
  if (visited.has(type)) {
    return false;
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
    if (isDatabaseSymbol(leaf.getSymbol(), checker, expectedName)) {
      return true;
    }
    for (const signature of leaf.getConstructSignatures()) {
      if (
        typeInheritsDatabaseClass(
          signature.getReturnType(),
          checker,
          expectedName,
          visited,
        )
      ) {
        return true;
      }
    }
    if (leaf.isClassOrInterface()) {
      for (const baseType of checker.getBaseTypes(leaf)) {
        if (
          typeInheritsDatabaseClass(baseType, checker, expectedName, visited)
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Checks via AST (local classes and `mixin*(base)` nesting) whether `expr` inherits `expectedName`.
 * @param expr - Heritage expression.
 * @param source - ESLint source code for scope lookup.
 * @param filename - Current file path.
 * @param expectedName - Base class name in `@nest-boot/database`.
 * @param visited - Visited AST nodes preventing cycles.
 * @returns True when `expr` traces to `expectedName`.
 */
function astInheritsDatabaseClass(
  expr: TSESTree.Expression,
  source: Readonly<SourceCode>,
  filename: string,
  expectedName: string,
  visited = new Set<TSESTree.Node>(),
): boolean {
  const unwrapped = unwrapExpression(expr);
  if (visited.has(unwrapped)) {
    return false;
  }
  visited.add(unwrapped);

  if (
    isBoundImportedSymbol(
      source,
      unwrapped,
      DATABASE_MODULE,
      expectedName,
      filename,
    )
  ) {
    return true;
  }

  if (ASTUtils.isIdentifier(unwrapped)) {
    const variable = ASTUtils.findVariable(
      source.getScope(unwrapped),
      unwrapped,
    );
    for (const def of variable?.defs ?? []) {
      if (def.type !== Scope.DefinitionType.ClassName) {
        continue;
      }
      if (isOwnDatabaseClass(def.node, filename, expectedName)) {
        return true;
      }
      if (
        def.node.superClass &&
        astInheritsDatabaseClass(
          def.node.superClass,
          source,
          filename,
          expectedName,
          visited,
        )
      ) {
        return true;
      }
    }
  }

  if (unwrapped.type === AST_NODE_TYPES.CallExpression) {
    const firstArg = unwrapped.arguments.at(0);
    if (
      firstArg &&
      firstArg.type !== AST_NODE_TYPES.SpreadElement &&
      astInheritsDatabaseClass(
        firstArg,
        source,
        filename,
        expectedName,
        visited,
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether a class heritage expression extends `expectedName` from `@nest-boot/database`
 * via either TypeScript's type graph or AST/mixin analysis.
 * @param superClass - Class `superClass` expression, or null.
 * @param source - ESLint source code.
 * @param filename - Current file path.
 * @param services - Optional TypeScript parser services.
 * @param expectedName - Target base class name (`"BaseEntity"` or `"EntityRepository"`).
 * @returns True when `superClass` inherits from `expectedName`.
 */
export function extendsDatabaseClass(
  superClass: TSESTree.Expression | null,
  source: Readonly<SourceCode>,
  filename: string,
  services: OptionalParserServices,
  expectedName: string,
): boolean {
  if (!superClass || isParameterDerivedSuperClass(superClass, source)) {
    return false;
  }
  if (astInheritsDatabaseClass(superClass, source, filename, expectedName)) {
    return true;
  }
  if (!services) {
    return false;
  }
  const tsNode = services.esTreeNodeToTSNodeMap.get(superClass);
  const superType = services.checker.getTypeAtLocation(tsNode);
  return typeInheritsDatabaseClass(superType, services.checker, expectedName);
}

/**
 * Finds an imported call decorator on `node` matching `expectedName` from `modules`.
 * @param node - Decorated class node.
 * @param source - ESLint source code.
 * @param modules - Allowed module specifier(s).
 * @param expectedName - Imported decorator name.
 * @param filename - Current file path.
 * @returns Matching decorator and its call expression, or null.
 */
export function findImportedCallDecorator(
  node: ClassLikeNode,
  source: Readonly<SourceCode>,
  modules: string | readonly string[],
  expectedName: string,
  filename?: string,
): { decorator: TSESTree.Decorator; call: TSESTree.CallExpression } | null {
  for (const decorator of node.decorators) {
    if (decorator.expression.type !== AST_NODE_TYPES.CallExpression) {
      continue;
    }
    if (
      isBoundImportedSymbol(
        source,
        decorator.expression.callee,
        modules,
        expectedName,
        filename,
      )
    ) {
      return { decorator, call: decorator.expression };
    }
  }
  return null;
}

/**
 * Finds an `@Entity(...)` decorator from MikroORM on `node`.
 * @param node - Decorated class node.
 * @param source - ESLint source code.
 * @param filename - Current file path.
 * @returns Matching decorator and call expression, or null.
 */
export function findEntityDecorator(
  node: ClassLikeNode,
  source: Readonly<SourceCode>,
  filename?: string,
): { decorator: TSESTree.Decorator; call: TSESTree.CallExpression } | null {
  return findImportedCallDecorator(
    node,
    source,
    ENTITY_DECORATOR_MODULES,
    "Entity",
    filename,
  );
}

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

/** Static or computed property node inside an object literal expression. */
export type ObjectExpressionProperty = TSESTree.Property & {
  value: TSESTree.Expression;
};

/**
 * Finds a named static property on an object literal expression.
 * @param objectExpr - Object literal expression.
 * @param key - Expected property name.
 * @param source - ESLint source code.
 * @returns Matching `Property` AST node, or undefined.
 */
export function findObjectProperty(
  objectExpr: TSESTree.ObjectExpression,
  key: string,
  source: Readonly<SourceCode>,
): ObjectExpressionProperty | undefined {
  for (let i = objectExpr.properties.length - 1; i >= 0; i--) {
    const prop = objectExpr.properties[i];
    if (
      prop.type === AST_NODE_TYPES.Property &&
      ASTUtils.getPropertyName(prop, source.getScope(prop)) === key
    ) {
      return prop;
    }
  }
  return undefined;
}

/**
 * Resolves the `Scope.Variable` for a simple identifier expression.
 * @param expr - AST expression.
 * @param source - ESLint source code for scope lookup.
 * @returns Bound variable, or null.
 */
export function resolveIdentifierVariable(
  expr: TSESTree.Expression,
  source: Readonly<SourceCode>,
): Scope.Variable | null {
  return ASTUtils.isIdentifier(expr)
    ? ASTUtils.findVariable(source.getScope(expr), expr)
    : null;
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
