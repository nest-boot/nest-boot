import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import {
  type RuleContext,
  type RuleListener,
  Scope,
  type SourceCode,
} from "@typescript-eslint/utils/ts-eslint";

import { unwrapExpression } from "./database.js";
import { resolveEffectiveReference } from "./imports.js";

/**
 * Finds named imports, re-exports and statically resolvable namespace uses of restricted exports.
 * @param context - ESLint rule context.
 * @param modules - Supported module specifiers.
 * @param names - Export names to report.
 * @param messageId - Diagnostic to report.
 * @returns Listeners for static and dynamic imports.
 */
export function restrictedNamedImports<M extends string>(
  context: Readonly<RuleContext<M, []>>,
  modules: readonly string[],
  names: readonly string[],
  messageId: M,
): RuleListener {
  const blocked = new Set(names);
  /**
   * Checks whether a module specifier node statically resolves to the restricted module.
   * @param node - Module specifier expression or literal to inspect.
   * @returns True when `node` is a restricted string literal or static template.
   */
  function isRestrictedSource(node: TSESTree.Node | null | undefined): boolean {
    if (!node) {
      return false;
    }
    if (node.type === AST_NODE_TYPES.Literal) {
      return typeof node.value === "string" && modules.includes(node.value);
    }
    return (
      node.type === AST_NODE_TYPES.TemplateLiteral &&
      node.expressions.length === 0 &&
      modules.includes(node.quasis[0]?.value.cooked ?? "")
    );
  }

  /**
   * Checks whether an expression is `import(the restricted module)` (optionally wrapped in TS assertions).
   * @param expr - Expression node to inspect.
   * @returns True when `expr` is a dynamic import of the restricted module.
   */
  function isRestrictedDynamicImport(
    expr: TSESTree.Expression | null | undefined,
  ): boolean {
    if (!expr) {
      return false;
    }
    const unwrapped = unwrapExpression(expr);
    return (
      unwrapped.type === AST_NODE_TYPES.ImportExpression &&
      isRestrictedSource(unwrapped.source)
    );
  }

  /**
   * Checks whether an expression is `await import(the restricted module)` (optionally wrapped in TS assertions).
   * @param expr - Expression node to inspect.
   * @returns True when `expr` awaits a dynamic import of the restricted module.
   */
  function isAwaitedRestrictedDynamicImport(
    expr: TSESTree.Expression | null | undefined,
  ): boolean {
    if (!expr) {
      return false;
    }
    const unwrapped = unwrapExpression(expr);
    return (
      unwrapped.type === AST_NODE_TYPES.AwaitExpression &&
      isRestrictedDynamicImport(unwrapped.argument)
    );
  }

  /**
   * Checks whether `fn` is the fulfillment callback of `import(the restricted module).then(fn)`.
   * @param fn - Function expression or arrow function node.
   * @param source - ESLint source code for property name evaluation.
   * @returns True when `fn` is the first argument of `.then(...)` on a restricted dynamic import.
   */
  function isRestrictedThenCallback(
    fn: TSESTree.Node,
    source: Readonly<SourceCode>,
  ): boolean {
    const parent = fn.parent;
    if (
      parent?.type !== AST_NODE_TYPES.CallExpression ||
      parent.arguments[0] !== fn ||
      parent.callee.type !== AST_NODE_TYPES.MemberExpression
    ) {
      return false;
    }
    return (
      ASTUtils.getPropertyName(
        parent.callee,
        source.getScope(parent.callee),
      ) === "then" && isRestrictedDynamicImport(parent.callee.object)
    );
  }

  /**
   * Checks whether a lexical `Scope.Variable` holds a restricted module namespace.
   * Covers `import * as ns`, `import ns = require(...)`, `const ns = await import(...)`,
   * and `import(...).then((ns) => ...)`.
   * @param variable - Resolved variable binding.
   * @param source - ESLint source code.
   * @returns True when `variable` represents a restricted module namespace object.
   */
  function isRestrictedNamespaceVariable(
    variable: Scope.Variable | null | undefined,
    source: Readonly<SourceCode>,
  ): boolean {
    if (!variable) {
      return false;
    }
    return variable.defs.some((def) => {
      if (
        def.type === Scope.DefinitionType.ImportBinding &&
        def.node.type === AST_NODE_TYPES.ImportNamespaceSpecifier &&
        def.parent.type === AST_NODE_TYPES.ImportDeclaration
      ) {
        return isRestrictedSource(def.parent.source);
      }
      if (
        def.node.type === AST_NODE_TYPES.TSImportEqualsDeclaration &&
        def.node.moduleReference.type ===
          AST_NODE_TYPES.TSExternalModuleReference
      ) {
        return isRestrictedSource(def.node.moduleReference.expression);
      }
      if (
        def.type === Scope.DefinitionType.Variable &&
        def.parent?.type === AST_NODE_TYPES.VariableDeclaration &&
        def.parent.kind === "const" &&
        def.node.id.type === AST_NODE_TYPES.Identifier
      ) {
        return isAwaitedRestrictedDynamicImport(def.node.init);
      }
      if (def.type === Scope.DefinitionType.Parameter) {
        const fn = def.node;
        return (
          (fn.type === AST_NODE_TYPES.ArrowFunctionExpression ||
            fn.type === AST_NODE_TYPES.FunctionExpression) &&
          fn.params[0] === def.name &&
          isRestrictedThenCallback(fn, source)
        );
      }
      return false;
    });
  }

  /**
   * Extracts the leftmost identifier name from an identifier or qualified type name.
   * @param node - Entity name node in a TypeScript `import("...").Qualifier` type.
   * @returns Root identifier name.
   */
  function getLeftmostEntityName(node: TSESTree.EntityName): string | null {
    let current: TSESTree.EntityName = node;
    while (current.type === AST_NODE_TYPES.TSQualifiedName) {
      current = current.left;
    }
    return ASTUtils.isIdentifier(current) ? current.name : null;
  }

  const source = context.sourceCode;

  /**
   * Reports restricted properties in an object destructuring pattern.
   * @param pattern - Object destructuring pattern to inspect.
   */
  function checkDestructuredObjectPattern(
    pattern: TSESTree.ObjectPattern,
  ): void {
    for (const prop of pattern.properties) {
      if (
        prop.type === AST_NODE_TYPES.Property &&
        blocked.has(ASTUtils.getPropertyName(prop, source.getScope(prop)) ?? "")
      ) {
        context.report({ node: prop, messageId });
      }
    }
  }

  /**
   * Reports restricted members on a namespace binding.
   * @param node - Member expression or qualified type name to inspect.
   */
  function checkNamespaceReference(node: TSESTree.Node): void {
    const ref = resolveEffectiveReference(source, node);
    if (
      ref?.member &&
      blocked.has(ref.member) &&
      isRestrictedNamespaceVariable(ref.variable, source)
    ) {
      context.report({ node, messageId });
    }
  }

  return {
    ImportDeclaration(node) {
      if (!isRestrictedSource(node.source)) {
        return;
      }
      for (const specifier of node.specifiers) {
        if (specifier.type !== AST_NODE_TYPES.ImportSpecifier) {
          continue;
        }
        const importedName = ASTUtils.isIdentifier(specifier.imported)
          ? specifier.imported.name
          : specifier.imported.value;
        if (blocked.has(importedName)) {
          context.report({ node: specifier, messageId });
        }
      }
    },

    ExportNamedDeclaration(node) {
      if (!isRestrictedSource(node.source)) {
        return;
      }
      for (const specifier of node.specifiers) {
        const exportedSourceName = ASTUtils.isIdentifier(specifier.local)
          ? specifier.local.name
          : specifier.local.value;
        if (blocked.has(exportedSourceName)) {
          context.report({ node: specifier, messageId });
        }
      }
    },

    ExportAllDeclaration(node) {
      if (isRestrictedSource(node.source)) {
        context.report({ node: node.source, messageId });
      }
    },

    MemberExpression(node) {
      if (
        isAwaitedRestrictedDynamicImport(node.object) &&
        blocked.has(ASTUtils.getPropertyName(node, source.getScope(node)) ?? "")
      ) {
        context.report({ node, messageId });
        return;
      }
      checkNamespaceReference(node);
    },

    TSQualifiedName(node) {
      if (node.parent.type === AST_NODE_TYPES.TSImportType) {
        return;
      }
      checkNamespaceReference(node);
    },

    VariableDeclarator(node) {
      if (node.id.type !== AST_NODE_TYPES.ObjectPattern || !node.init) {
        return;
      }
      if (isAwaitedRestrictedDynamicImport(node.init)) {
        checkDestructuredObjectPattern(node.id);
        return;
      }
      if (ASTUtils.isIdentifier(node.init)) {
        const variable = ASTUtils.findVariable(
          source.getScope(node.init),
          node.init,
        );
        if (isRestrictedNamespaceVariable(variable, source)) {
          checkDestructuredObjectPattern(node.id);
        }
      }
    },

    CallExpression(node) {
      if (
        node.callee.type !== AST_NODE_TYPES.MemberExpression ||
        ASTUtils.getPropertyName(node.callee, source.getScope(node.callee)) !==
          "then" ||
        !isRestrictedDynamicImport(node.callee.object)
      ) {
        return;
      }
      const callback = node.arguments[0];
      if (
        callback?.type === AST_NODE_TYPES.ArrowFunctionExpression ||
        callback?.type === AST_NODE_TYPES.FunctionExpression
      ) {
        const firstParam = callback.params[0];
        if (firstParam?.type === AST_NODE_TYPES.ObjectPattern) {
          checkDestructuredObjectPattern(firstParam);
        }
      }
    },

    TSImportType(node) {
      if (
        isRestrictedSource(node.source) &&
        node.qualifier &&
        blocked.has(getLeftmostEntityName(node.qualifier) ?? "")
      ) {
        context.report({ node, messageId });
      }
    },
  };
}
