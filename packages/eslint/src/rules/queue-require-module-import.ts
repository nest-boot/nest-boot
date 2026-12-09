import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { isSymbolFlagSet, isTypeFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import { resolveConstExpression } from "../structure/resolve-const-expression.js";
import { createRule } from "../utils/createRule.js";
import {
  collectLeafTypes,
  findImportedCallDecorator,
  findObjectProperty,
  getOptionalParserServices,
  isBoundImportedSymbol,
  type OptionalParserServices,
  resolveIdentifierVariable,
  unwrapExpression,
} from "../utils/database.js";
import {
  resolveCanonicalClassSymbol,
  resolveReferencedClassName,
} from "../utils/database-repository.js";
import { findEnclosingPackage, getSymbolOriginName } from "../utils/imports.js";

const QUEUE_MODULE = "@nest-boot/queue";

/**
 * Checks whether a TypeScript symbol originates from `expectedName` in `@nest-boot/queue`.
 * @param symbol - TypeScript symbol to inspect.
 * @param checker - TypeScript type checker.
 * @param expectedName - Exported symbol name to match.
 * @returns True when `symbol` resolves to `expectedName` from `@nest-boot/queue`.
 */
function isQueuePackageSymbol(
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
  return getSymbolOriginName(target, QUEUE_MODULE) === expectedName;
}

/**
 * Traverses TypeScript instance/constructor types to detect inheritance from `BaseQueue`.
 * @param type - Root TypeScript type.
 * @param checker - TypeScript type checker.
 * @param visited - Visited types preventing cycles.
 * @returns True when `type` constructs or inherits `BaseQueue` from `@nest-boot/queue`.
 */
function typeInheritsBaseQueue(
  type: ts.Type,
  checker: ts.TypeChecker,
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
    if (isQueuePackageSymbol(leaf.getSymbol(), checker, "BaseQueue")) {
      return true;
    }
    for (const signature of leaf.getConstructSignatures()) {
      if (typeInheritsBaseQueue(signature.getReturnType(), checker, visited)) {
        return true;
      }
    }
    if (leaf.isClassOrInterface()) {
      for (const baseType of checker.getBaseTypes(leaf)) {
        if (typeInheritsBaseQueue(baseType, checker, visited)) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Checks whether a TypeScript AST decorator on a class refers to `@Queue` from `@nest-boot/queue`.
 * @param decorator - TypeScript decorator node.
 * @param sourceFile - Source file containing the decorated class.
 * @param checker - TypeScript type checker.
 * @returns True when `decorator` invokes `@Queue(...)` from `@nest-boot/queue`.
 */
function isTsQueueDecorator(
  decorator: ts.Decorator,
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
): boolean {
  if (!ts.isCallExpression(decorator.expression)) {
    return false;
  }
  const callee = decorator.expression.expression;
  if (
    isQueuePackageSymbol(checker.getSymbolAtLocation(callee), checker, "Queue")
  ) {
    return true;
  }
  for (const statement of sourceFile.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      statement.moduleSpecifier.text !== QUEUE_MODULE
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
        (el) =>
          (el.propertyName ?? el.name).text === "Queue" &&
          el.name.text === callee.text,
      )
    ) {
      return true;
    }
    if (
      ts.isNamespaceImport(bindings) &&
      ts.isPropertyAccessExpression(callee) &&
      ts.isIdentifier(callee.expression) &&
      callee.expression.text === bindings.name.text &&
      callee.name.text === "Queue"
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Checks via AST scope whether `expr` inherits `BaseQueue` or a `@Queue`-decorated local class.
 * @param expr - Heritage expression.
 * @param source - ESLint source code.
 * @param filename - Current file path.
 * @param visited - Visited AST nodes preventing cycles.
 * @returns True when `expr` traces to `BaseQueue` or `@Queue`.
 */
function astInheritsQueueClass(
  expr: TSESTree.Expression,
  source: Readonly<SourceCode>,
  filename: string,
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
      QUEUE_MODULE,
      "BaseQueue",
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
      if (
        (def.node.id?.name === "BaseQueue" &&
          findEnclosingPackage(filename)?.name === QUEUE_MODULE) ||
        findImportedCallDecorator(
          def.node,
          source,
          QUEUE_MODULE,
          "Queue",
          filename,
        ) !== null ||
        (def.node.superClass !== null &&
          astInheritsQueueClass(def.node.superClass, source, filename, visited))
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Checks whether a provider expression references a `@Queue()` or `BaseQueue` class.
 * @param expr - Provider class reference expression.
 * @param source - ESLint source code for the current file.
 * @param filename - Current file path.
 * @param services - Optional TypeScript parser services.
 * @returns True when `expr` resolves to a queue class.
 */
function isQueueClassReference(
  expr: TSESTree.Expression,
  source: Readonly<SourceCode>,
  filename: string,
  services: OptionalParserServices,
): boolean {
  const resolved = resolveConstExpression(expr, source);
  if (
    isBoundImportedSymbol(source, resolved, QUEUE_MODULE, "BaseQueue", filename)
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
        QUEUE_MODULE,
        "Queue",
        filename,
      ) !== null ||
      (def.node.superClass !== null &&
        astInheritsQueueClass(def.node.superClass, source, filename))
    ) {
      return true;
    }
  }

  if (services) {
    const tsNode = services.esTreeNodeToTSNodeMap.get(resolved);
    const exprType = services.checker.getTypeAtLocation(tsNode);
    if (typeInheritsBaseQueue(exprType, services.checker)) {
      return true;
    }
    const classSym = resolveCanonicalClassSymbol(resolved, services);
    const classDecl = classSym?.getDeclarations()?.find(ts.isClassDeclaration);
    if (classDecl) {
      const declSource = classDecl.getSourceFile();
      if (
        (ts.getDecorators(classDecl) ?? []).some((dec) =>
          isTsQueueDecorator(dec, declSource, services.checker),
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Flattens an array expression, expanding statically resolvable `const` array spreads.
 * @param arrayExpr - Target array expression.
 * @param source - ESLint source code.
 * @param visited - Visited array expressions preventing cycles.
 * @returns Flattened expressions and whether any unresolved spread was encountered.
 */
function flattenArrayElements(
  arrayExpr: TSESTree.ArrayExpression,
  source: Readonly<SourceCode>,
  visited = new Set<TSESTree.ArrayExpression>(),
): { elements: TSESTree.Expression[]; hasOpaqueSpread: boolean } {
  if (visited.has(arrayExpr)) {
    return { elements: [], hasOpaqueSpread: false };
  }
  visited.add(arrayExpr);

  const elements: TSESTree.Expression[] = [];
  let hasOpaqueSpread = false;

  for (const element of arrayExpr.elements) {
    if (!element) {
      continue;
    }
    if (element.type === AST_NODE_TYPES.SpreadElement) {
      const spreadTarget = resolveConstExpression(element.argument, source);
      if (spreadTarget.type === AST_NODE_TYPES.ArrayExpression) {
        const nested = flattenArrayElements(spreadTarget, source, visited);
        elements.push(...nested.elements);
        if (nested.hasOpaqueSpread) {
          hasOpaqueSpread = true;
        }
      } else {
        hasOpaqueSpread = true;
      }
      continue;
    }
    elements.push(element);
  }

  return { elements, hasOpaqueSpread };
}

/**
 * Checks whether an expression in `@Module({ imports })` imports `QueueModule` or `QueueCoreModule`.
 * @param expr - Module import entry expression.
 * @param source - ESLint source code.
 * @param filename - Current file path.
 * @param services - Optional TypeScript parser services.
 * @returns True when `expr` registers `QueueModule` (or `QueueCoreModule`).
 */
function isQueueModuleImport(
  expr: TSESTree.Expression,
  source: Readonly<SourceCode>,
  filename: string,
  services: OptionalParserServices,
): boolean {
  const resolved = resolveConstExpression(expr, source);
  if (
    isBoundImportedSymbol(
      source,
      resolved,
      QUEUE_MODULE,
      "QueueModule",
      filename,
    )
  ) {
    return true;
  }
  if (
    resolveReferencedClassName(resolved, source, services) === "QueueCoreModule"
  ) {
    return true;
  }
  if (resolved.type === AST_NODE_TYPES.CallExpression) {
    if (
      resolved.callee.type === AST_NODE_TYPES.MemberExpression &&
      isBoundImportedSymbol(
        source,
        resolved.callee.object,
        QUEUE_MODULE,
        "QueueModule",
        filename,
      )
    ) {
      return true;
    }
    const firstArg = resolved.arguments.at(0);
    if (
      firstArg?.type === AST_NODE_TYPES.ArrowFunctionExpression &&
      firstArg.body.type !== AST_NODE_TYPES.BlockStatement
    ) {
      return isQueueModuleImport(firstArg.body, source, filename, services);
    }
  }
  return false;
}

export default createRule<[], "missingQueueModuleImport">({
  name: "queue-require-module-import",
  meta: {
    type: "problem",
    docs: {
      description:
        "require importing QueueModule in @Module definitions that register @Queue() providers",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      missingQueueModuleImport:
        'Import "QueueModule" in this "@Module({ imports })" when registering queue "{{name}}" in "providers" so root queue connection and prefix options are bound.',
    },
  },
  create(context) {
    const source = context.sourceCode;
    const services = getOptionalParserServices(source);

    return {
      Decorator({ expression: call }) {
        if (
          call.type !== AST_NODE_TYPES.CallExpression ||
          !isBoundImportedSymbol(
            source,
            call.callee,
            "@nestjs/common",
            "Module",
            context.filename,
          )
        ) {
          return;
        }

        const metadata = call.arguments.at(0);
        if (metadata?.type !== AST_NODE_TYPES.ObjectExpression) {
          return;
        }

        const providersProp = findObjectProperty(metadata, "providers", source);
        if (!providersProp) {
          return;
        }
        const providersValue = resolveConstExpression(
          providersProp.value,
          source,
        );
        if (providersValue.type !== AST_NODE_TYPES.ArrayExpression) {
          return;
        }

        const { elements: providerElements } = flattenArrayElements(
          providersValue,
          source,
        );
        const queueTargets: TSESTree.Expression[] = [];

        for (const entry of providerElements) {
          const resolvedEntry = resolveConstExpression(entry, source);
          let targetNode: TSESTree.Expression | null = entry;
          if (resolvedEntry.type === AST_NODE_TYPES.ObjectExpression) {
            targetNode =
              findObjectProperty(resolvedEntry, "useClass", source)?.value ??
              null;
          }
          if (
            targetNode &&
            isQueueClassReference(
              targetNode,
              source,
              context.filename,
              services,
            )
          ) {
            queueTargets.push(targetNode);
          }
        }

        if (queueTargets.length === 0) {
          return;
        }

        const importsProp = findObjectProperty(metadata, "imports", source);
        if (importsProp) {
          const importsValue = resolveConstExpression(
            importsProp.value,
            source,
          );
          if (importsValue.type !== AST_NODE_TYPES.ArrayExpression) {
            return;
          }
          const { elements: importElements, hasOpaqueSpread } =
            flattenArrayElements(importsValue, source);
          if (
            hasOpaqueSpread ||
            importElements.some((item) =>
              isQueueModuleImport(item, source, context.filename, services),
            )
          ) {
            return;
          }
        }

        for (const targetNode of queueTargets) {
          const name =
            resolveReferencedClassName(
              resolveConstExpression(targetNode, source),
              source,
              services,
            ) ?? source.getText(targetNode);
          context.report({
            node: targetNode,
            messageId: "missingQueueModuleImport",
            data: { name },
          });
        }
      },
    };
  },
});
