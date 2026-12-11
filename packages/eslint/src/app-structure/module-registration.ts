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
  inlineImports?: TSESTree.ArrayExpression;
}

/**
 * Follows local constants through TypeScript assertions commonly used in module metadata.
 * @param expression - Import entry or array expression.
 * @param sourceCode - Lexical bindings for local constants.
 * @returns The expression that supplies the runtime value.
 */
function resolveModuleExpression(
  expression: TSESTree.Expression,
  sourceCode: Readonly<TSESLint.SourceCode>,
): TSESTree.Expression {
  const visited = new Set<TSESTree.Expression>();
  let value = resolveConstExpression(expression, sourceCode);
  while (
    !visited.has(value) &&
    (value.type === AST_NODE_TYPES.TSAsExpression ||
      value.type === AST_NODE_TYPES.TSSatisfiesExpression ||
      value.type === AST_NODE_TYPES.TSTypeAssertion)
  ) {
    visited.add(value);
    value = resolveConstExpression(value.expression, sourceCode);
  }
  return value;
}

/**
 * Checks that a direct edit cannot turn another import into a duplicate root registration.
 * @param imports - Inline imports array containing the candidate.
 * @param entry - Bare class that would receive a root registration.
 * @param source - Parser services and lexical scope.
 * @returns Whether every sibling has a known, distinct role.
 */
function canAddRootRegistration(
  imports: TSESTree.ArrayExpression,
  entry: TSESTree.Expression,
  source: Readonly<TSESLint.SourceCode>,
): boolean {
  const isNestBoot = (specifier: string) => specifier.startsWith("@nest-boot/");
  const name = importedReferenceName(entry, source, isNestBoot);
  return imports.elements.every((sibling) => {
    if (sibling === entry) {
      return true;
    }
    if (!sibling || sibling.type === AST_NODE_TYPES.SpreadElement) {
      return false;
    }
    const value = resolveModuleExpression(sibling, source);
    if (
      value.type === AST_NODE_TYPES.CallExpression &&
      value.callee.type === AST_NODE_TYPES.MemberExpression
    ) {
      const target = importedReferenceName(
        value.callee.object,
        source,
        isNestBoot,
      );
      const method = ASTUtils.getPropertyName(value.callee);
      const [options] = value.arguments;
      return Boolean(
        target &&
        target !== name &&
        method === "forRoot" &&
        (!options ||
          (value.arguments.length === 1 &&
            options.type === AST_NODE_TYPES.ObjectExpression &&
            options.properties.length === 0)),
      );
    }
    // A sibling module may already register the candidate in its own imports.
    return false;
  });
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
  const argument = call.arguments[0];
  if (!argument || argument.type === AST_NODE_TYPES.SpreadElement) {
    return [];
  }
  const metadata = resolveModuleExpression(argument, sourceCode);
  if (metadata.type !== AST_NODE_TYPES.ObjectExpression) {
    return [];
  }

  const results: NestModuleImportEntry[] = [];
  for (const prop of metadata.properties) {
    if (
      prop.type !== AST_NODE_TYPES.Property ||
      ASTUtils.getPropertyName(prop) !== "imports"
    ) {
      continue;
    }
    const imported = resolveModuleExpression(prop.value, sourceCode);
    if (imported.type !== AST_NODE_TYPES.ArrayExpression) {
      continue;
    }
    const entries = [...imported.elements];
    const visited = new Set([imported]);
    for (const entry of entries) {
      if (entry?.type === AST_NODE_TYPES.SpreadElement) {
        const array = resolveModuleExpression(entry.argument, sourceCode);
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
        value: resolveModuleExpression(entry, sourceCode),
        inlineImports:
          metadata === argument && entry.parent === prop.value
            ? imported
            : undefined,
      });
    }
  }
  return results;
}

/**
 * Inspects whether a referenced expression exposes a callable static `forRoot` method
 * and whether it accepts zero arguments.
 * @param tsNode - TypeScript node referencing the module class.
 * @param checker - Type checker for the current program.
 * @returns Whether the module supports root registration and an empty call.
 */
function inspectStaticForRoot(
  tsNode: ts.Node,
  checker: ts.TypeChecker,
): { hasForRoot: boolean; supportsEmptyCall: boolean } {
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
  const supportsEmptyCall = signatures.some((signature) =>
    signature.getParameters().every((param) => {
      const decl = param.valueDeclaration;
      if ((param.flags & ts.SymbolFlags.Optional) !== 0) {
        return true;
      }
      if (!decl || !ts.isParameter(decl)) {
        return false;
      }
      // A rest tuple can require positional arguments even with a single rest parameter.
      if (decl.dotDotDotToken) {
        return checker.isArrayType(checker.getTypeAtLocation(decl));
      }
      return Boolean(decl.questionToken ?? decl.initializer);
    }),
  );
  return { hasForRoot: true, supportsEmptyCall };
}

export const moduleRegistration: TSESLint.RuleModule<
  "requireForRoot" | "disallowForRoot",
  ["root" | "feature"]
> = {
  meta: {
    type: "problem",
    fixable: "code",
    schema: [{ type: "string", enum: ["root", "feature"] }],
    defaultOptions: ["root"],
    messages: {
      disallowForRoot:
        "Register {{name}}.{{method}}() in AppModule. Import {{name}} or its feature registration in this module.",
      requireForRoot:
        "Remove the bare {{name}} import from AppModule if a root registration already exists. Otherwise register {{name}} via .forRoot() or .forRootAsync().",
    },
  },
  create(context) {
    const { sourceCode } = context;
    const services = sourceCode.parserServices;
    const checker = services?.program?.getTypeChecker();
    const nodes = services?.esTreeNodeToTSNodeMap;
    if (context.options[0] === "feature") {
      const reported = new Set<TSESTree.CallExpression>();
      const checkCall = (node: TSESTree.CallExpression, inImports: boolean) => {
        const callee = node.callee;
        if (
          callee.type !== AST_NODE_TYPES.MemberExpression ||
          reported.has(node)
        ) {
          return;
        }
        const method = ASTUtils.getPropertyName(callee);
        if (method !== "forRoot" && method !== "forRootAsync") {
          return;
        }
        if (!inImports) {
          if (!checker || !nodes) {
            return;
          }
          const call = nodes.get(node);
          const result = checker.getAwaitedType(
            checker.getTypeAtLocation(call),
          );
          // Outside Nest imports, a constructor alone could be an ordinary class factory.
          const returnsDynamicModule = (
            result?.isUnion() ? result.types : [result]
          ).some((type) => {
            const module = type?.getProperty("module");
            return (
              module &&
              checker
                .getTypeOfSymbolAtLocation(module, call)
                .getConstructSignatures().length > 0
            );
          });
          if (!returnsDynamicModule) {
            return;
          }
        }
        reported.add(node);
        context.report({
          node,
          messageId: "disallowForRoot",
          data: { name: sourceCode.getText(callee.object), method },
        });
      };
      return {
        CallExpression(node) {
          checkCall(node, false);
        },
        Decorator(decorator) {
          for (const { value } of collectNestModuleImports(
            decorator,
            sourceCode,
          )) {
            if (value.type === AST_NODE_TYPES.CallExpression) {
              checkCall(value, true);
            }
          }
        },
      };
    }
    if (!checker || !nodes) {
      return {};
    }
    return {
      Decorator(decorator) {
        for (const { entry, value, inlineImports } of collectNestModuleImports(
          decorator,
          sourceCode,
        )) {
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
            nodes.get(value),
            checker,
          );
          if (!hasForRoot) {
            continue;
          }
          context.report({
            node: entry,
            messageId: "requireForRoot",
            data: { name: importedName },
            fix:
              entry === value &&
              supportsEmptyCall &&
              inlineImports &&
              canAddRootRegistration(inlineImports, entry, sourceCode)
                ? (fixer) => fixer.insertTextAfter(entry, ".forRoot()")
                : null,
          });
        }
      },
    };
  },
};
