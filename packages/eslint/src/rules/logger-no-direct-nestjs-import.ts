import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";

import { createRule } from "../utils/createRule.js";
import { unwrapExpression } from "../utils/database.js";
import {
  findEnclosingPackage,
  resolveEffectiveReference,
} from "../utils/imports.js";

const NESTJS_COMMON_MODULE = "@nestjs/common";

/**
 * Checks whether a module specifier node statically resolves to `"@nestjs/common"`.
 * @param node - Module specifier expression or literal to inspect.
 * @returns True when `node` is `"@nestjs/common"` or `` `@nestjs/common` ``.
 */
function isNestCommonSource(node: TSESTree.Node | null | undefined): boolean {
  if (!node) {
    return false;
  }
  if (node.type === AST_NODE_TYPES.Literal) {
    return node.value === NESTJS_COMMON_MODULE;
  }
  return (
    node.type === AST_NODE_TYPES.TemplateLiteral &&
    node.expressions.length === 0 &&
    node.quasis[0]?.value.cooked === NESTJS_COMMON_MODULE
  );
}

/**
 * Checks whether an expression is `import("@nestjs/common")` (optionally wrapped in TS assertions).
 * @param expr - Expression node to inspect.
 * @returns True when `expr` is a dynamic import of `@nestjs/common`.
 */
function isNestCommonDynamicImport(
  expr: TSESTree.Expression | null | undefined,
): boolean {
  if (!expr) {
    return false;
  }
  const unwrapped = unwrapExpression(expr);
  return (
    unwrapped.type === AST_NODE_TYPES.ImportExpression &&
    isNestCommonSource(unwrapped.source)
  );
}

/**
 * Checks whether an expression is `await import("@nestjs/common")` (optionally wrapped in TS assertions).
 * @param expr - Expression node to inspect.
 * @returns True when `expr` awaits a dynamic import of `@nestjs/common`.
 */
function isAwaitedNestCommonDynamicImport(
  expr: TSESTree.Expression | null | undefined,
): boolean {
  if (!expr) {
    return false;
  }
  const unwrapped = unwrapExpression(expr);
  return (
    unwrapped.type === AST_NODE_TYPES.AwaitExpression &&
    isNestCommonDynamicImport(unwrapped.argument)
  );
}

/**
 * Checks whether `fn` is the fulfillment callback of `import("@nestjs/common").then(fn)`.
 * @param fn - Function expression or arrow function node.
 * @param source - ESLint source code for property name evaluation.
 * @returns True when `fn` is the first argument of `.then(...)` on a dynamic `@nestjs/common` import.
 */
function isNestCommonThenCallback(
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
    ASTUtils.getPropertyName(parent.callee, source.getScope(parent.callee)) ===
      "then" && isNestCommonDynamicImport(parent.callee.object)
  );
}

/**
 * Checks whether a lexical `Scope.Variable` holds the `@nestjs/common` module namespace.
 * Covers `import * as ns`, `import ns = require(...)`, `const ns = await import(...)`,
 * and `import(...).then((ns) => ...)`.
 * @param variable - Resolved variable binding.
 * @param source - ESLint source code.
 * @returns True when `variable` represents the `@nestjs/common` namespace object.
 */
function isNestCommonNamespaceVariable(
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
      return isNestCommonSource(def.parent.source);
    }
    if (
      def.node.type === AST_NODE_TYPES.TSImportEqualsDeclaration &&
      def.node.moduleReference.type === AST_NODE_TYPES.TSExternalModuleReference
    ) {
      return isNestCommonSource(def.node.moduleReference.expression);
    }
    if (
      def.type === Scope.DefinitionType.Variable &&
      def.parent?.type === AST_NODE_TYPES.VariableDeclaration &&
      def.parent.kind === "const" &&
      def.node.id.type === AST_NODE_TYPES.Identifier
    ) {
      return isAwaitedNestCommonDynamicImport(def.node.init);
    }
    if (def.type === Scope.DefinitionType.Parameter) {
      const fn = def.node;
      return (
        (fn.type === AST_NODE_TYPES.ArrowFunctionExpression ||
          fn.type === AST_NODE_TYPES.FunctionExpression) &&
        fn.params[0] === def.name &&
        isNestCommonThenCallback(fn, source)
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

export default createRule<[], "useNestBootLogger">({
  name: "logger-no-direct-nestjs-import",
  meta: {
    type: "problem",
    docs: {
      description:
        "require importing Logger from @nest-boot/logger instead of @nestjs/common",
      recommended: false,
    },
    schema: [],
    messages: {
      useNestBootLogger:
        'Import "Logger" (and "LoggerModule") from "@nest-boot/logger" instead of "@nestjs/common" so logs correlate with RequestContext.',
    },
  },
  create(context) {
    if (
      findEnclosingPackage(context.physicalFilename)?.name ===
      "@nest-boot/logger"
    ) {
      return {};
    }

    const source = context.sourceCode;

    /**
     * Reports any `"Logger"` property inside an `ObjectPattern` destructuring `@nestjs/common`.
     * @param pattern - Object destructuring pattern to inspect.
     */
    function checkDestructuredObjectPattern(
      pattern: TSESTree.ObjectPattern,
    ): void {
      for (const prop of pattern.properties) {
        if (
          prop.type === AST_NODE_TYPES.Property &&
          ASTUtils.getPropertyName(prop, source.getScope(prop)) === "Logger"
        ) {
          context.report({ node: prop, messageId: "useNestBootLogger" });
        }
      }
    }

    /**
     * Reports namespace member accesses (`ns.Logger`) on any `@nestjs/common` namespace binding.
     * @param node - Member expression or qualified type name to inspect.
     */
    function checkNamespaceLoggerReference(node: TSESTree.Node): void {
      const ref = resolveEffectiveReference(source, node);
      if (
        ref?.member === "Logger" &&
        isNestCommonNamespaceVariable(ref.variable, source)
      ) {
        context.report({ node, messageId: "useNestBootLogger" });
      }
    }

    return {
      ImportDeclaration(node) {
        if (!isNestCommonSource(node.source)) {
          return;
        }
        for (const specifier of node.specifiers) {
          if (specifier.type !== AST_NODE_TYPES.ImportSpecifier) {
            continue;
          }
          const importedName = ASTUtils.isIdentifier(specifier.imported)
            ? specifier.imported.name
            : specifier.imported.value;
          if (importedName === "Logger") {
            context.report({ node: specifier, messageId: "useNestBootLogger" });
          }
        }
      },

      ExportNamedDeclaration(node) {
        if (!isNestCommonSource(node.source)) {
          return;
        }
        for (const specifier of node.specifiers) {
          const exportedSourceName = ASTUtils.isIdentifier(specifier.local)
            ? specifier.local.name
            : specifier.local.value;
          if (exportedSourceName === "Logger") {
            context.report({ node: specifier, messageId: "useNestBootLogger" });
          }
        }
      },

      ExportAllDeclaration(node) {
        if (isNestCommonSource(node.source)) {
          context.report({ node: node.source, messageId: "useNestBootLogger" });
        }
      },

      MemberExpression(node) {
        if (
          isAwaitedNestCommonDynamicImport(node.object) &&
          ASTUtils.getPropertyName(node, source.getScope(node)) === "Logger"
        ) {
          context.report({ node, messageId: "useNestBootLogger" });
          return;
        }
        checkNamespaceLoggerReference(node);
      },

      TSQualifiedName(node) {
        if (node.parent.type === AST_NODE_TYPES.TSImportType) {
          return;
        }
        checkNamespaceLoggerReference(node);
      },

      VariableDeclarator(node) {
        if (node.id.type !== AST_NODE_TYPES.ObjectPattern || !node.init) {
          return;
        }
        if (isAwaitedNestCommonDynamicImport(node.init)) {
          checkDestructuredObjectPattern(node.id);
          return;
        }
        if (ASTUtils.isIdentifier(node.init)) {
          const variable = ASTUtils.findVariable(
            source.getScope(node.init),
            node.init,
          );
          if (isNestCommonNamespaceVariable(variable, source)) {
            checkDestructuredObjectPattern(node.id);
          }
        }
      },

      CallExpression(node) {
        if (
          node.callee.type !== AST_NODE_TYPES.MemberExpression ||
          ASTUtils.getPropertyName(
            node.callee,
            source.getScope(node.callee),
          ) !== "then" ||
          !isNestCommonDynamicImport(node.callee.object)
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
          isNestCommonSource(node.source) &&
          node.qualifier &&
          getLeftmostEntityName(node.qualifier) === "Logger"
        ) {
          context.report({ node, messageId: "useNestBootLogger" });
        }
      },
    };
  },
});
