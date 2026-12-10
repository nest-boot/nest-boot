import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import * as ts from "typescript";

import { importedReferenceName } from "../structure/imported-reference.js";
import { resolveConstExpression } from "../structure/resolve-const-expression.js";

interface NestModuleImportEntry {
  entry: TSESTree.Expression;
  value: TSESTree.Expression;
}

/**
 * Collects flattened import entries from `@Module({ imports: [...] })` decorators.
 * @param decorator - Class decorator AST node.
 * @param sourceCode - ESLint source code for scope resolution.
 * @returns Flattened `{ entry, value }` entries from `imports`.
 */
function collectNestModuleImports(
  decorator: TSESTree.Decorator,
  sourceCode: Readonly<TSESLint.SourceCode>,
): NestModuleImportEntry[] {
  const call = decorator.expression;
  if (
    call.type !== AST_NODE_TYPES.CallExpression ||
    importedReferenceName(call.callee, sourceCode, "@nestjs/common") !==
      "Module"
  ) {
    return [];
  }
  const metadata = call.arguments[0];
  if (metadata?.type !== AST_NODE_TYPES.ObjectExpression) {
    return [];
  }

  const results: NestModuleImportEntry[] = [];
  for (const prop of metadata.properties) {
    if (
      prop.type !== AST_NODE_TYPES.Property ||
      ASTUtils.getPropertyName(prop) !== "imports" ||
      (prop.value.type !== AST_NODE_TYPES.ArrayExpression &&
        prop.value.type !== AST_NODE_TYPES.Identifier)
    ) {
      continue;
    }
    const imported = resolveConstExpression(prop.value, sourceCode);
    if (imported.type !== AST_NODE_TYPES.ArrayExpression) {
      continue;
    }
    const entries = [...imported.elements];
    const visited = new Set([imported]);
    for (const entry of entries) {
      if (entry?.type === AST_NODE_TYPES.SpreadElement) {
        const array = resolveConstExpression(entry.argument, sourceCode);
        if (
          array.type === AST_NODE_TYPES.ArrayExpression &&
          !visited.has(array)
        ) {
          visited.add(array);
          for (const element of array.elements) {
            entries.push(element);
          }
        }
        continue;
      }
      if (!entry) {
        continue;
      }
      results.push({
        entry,
        value: resolveConstExpression(entry, sourceCode),
      });
    }
  }
  return results;
}

/**
 * Inspects whether a referenced expression exposes a callable static `forRoot` method
 * and whether it accepts zero arguments.
 * @param node - Expression referencing a module class.
 * @param sourceCode - ESLint source code providing TypeScript parser services.
 * @returns Whether `forRoot` exists and supports zero-argument invocation.
 */
function inspectStaticForRoot(
  node: TSESTree.Expression,
  sourceCode: Readonly<TSESLint.SourceCode>,
): { hasForRoot: boolean; supportsEmptyCall: boolean } {
  const services = sourceCode.parserServices;
  const checker = services?.program?.getTypeChecker();
  if (!services?.esTreeNodeToTSNodeMap || !checker) {
    return { hasForRoot: false, supportsEmptyCall: false };
  }
  const tsNode = services.esTreeNodeToTSNodeMap.get(node);
  const type = checker.getTypeAtLocation(tsNode);
  const forRootProp = type.getProperty("forRoot");
  if (!forRootProp) {
    return { hasForRoot: false, supportsEmptyCall: false };
  }
  const forRootType = checker.getTypeOfSymbolAtLocation(forRootProp, tsNode);
  const signatures = forRootType.getCallSignatures();
  if (signatures.length === 0) {
    return { hasForRoot: false, supportsEmptyCall: false };
  }
  const supportsEmptyCall = signatures.some((sig) => {
    const params = sig.getParameters();
    if (params.length === 0) {
      return true;
    }
    const first = params[0];
    const decl = first.valueDeclaration;
    return Boolean(
      (first.flags & ts.SymbolFlags.Optional) !== 0 ||
      (decl &&
        ts.isParameter(decl) &&
        Boolean(decl.questionToken ?? decl.initializer ?? decl.dotDotDotToken)),
    );
  });
  return { hasForRoot: true, supportsEmptyCall };
}

export const moduleRegistration: TSESLint.RuleModule<
  "requireForRoot" | "disallowForRoot" | "disallowRootRegistration",
  ["root" | "feature"]
> = {
  meta: {
    type: "problem",
    fixable: "code",
    schema: [
      {
        type: "string",
        enum: ["root", "feature"],
        description:
          "Enforce forRoot() in AppModule ('root') and disallow forRoot() in feature modules ('feature').",
      },
    ],
    defaultOptions: ["feature"],
    messages: {
      requireForRoot:
        "Register configurable Nest Boot module {{name}} in AppModule via {{name}}.forRoot() or {{name}}.forRootAsync() instead of importing the static class directly.",
      disallowForRoot:
        "Do not call {{name}}.{{method}}() in a feature module. Configure root options once in AppModule (or src/app/modules/) and import the static {{name}} class here.",
      disallowRootRegistration:
        "Do not import root dynamic module registration {{name}} in a feature module. Import the static module class (or call .forFeature()) instead.",
    },
  },
  create(context) {
    const mode = context.options[0] ?? "feature";
    const { sourceCode } = context;

    return {
      Decorator(decorator) {
        for (const { entry, value } of collectNestModuleImports(
          decorator,
          sourceCode,
        )) {
          if (mode === "root") {
            if (value.type === AST_NODE_TYPES.CallExpression) {
              continue;
            }
            const importedName = importedReferenceName(
              value,
              sourceCode,
              (specifier) => specifier.startsWith("@nest-boot/"),
            );
            if (!importedName) {
              continue;
            }
            const { hasForRoot, supportsEmptyCall } = inspectStaticForRoot(
              value,
              sourceCode,
            );
            if (!hasForRoot) {
              continue;
            }
            context.report({
              node: entry,
              messageId: "requireForRoot",
              data: { name: importedName },
              fix:
                entry === value && supportsEmptyCall
                  ? (fixer) => fixer.insertTextAfter(entry, ".forRoot()")
                  : null,
            });
            continue;
          }

          if (
            value.type === AST_NODE_TYPES.CallExpression &&
            value.callee.type === AST_NODE_TYPES.MemberExpression
          ) {
            const method = ASTUtils.getPropertyName(value.callee);
            if (method === "forRoot" || method === "forRootAsync") {
              const name = sourceCode.getText(value.callee.object);
              context.report({
                node: entry,
                messageId: "disallowForRoot",
                data: { name, method },
                fix:
                  entry === value &&
                  method === "forRoot" &&
                  value.arguments.length === 0
                    ? (fixer) => fixer.replaceText(entry, name)
                    : null,
              });
              continue;
            }
          }

          const registrationName = importedReferenceName(
            value,
            sourceCode,
            (specifier) => specifier.startsWith("@/app/modules/"),
          );
          if (registrationName) {
            context.report({
              node: entry,
              messageId: "disallowRootRegistration",
              data: { name: registrationName },
            });
          }
        }
      },
    };
  },
};
