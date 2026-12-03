import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";

import { importedReferenceName } from "../structure/imported-reference.js";
import { resolveConstExpression } from "../structure/resolve-const-expression.js";

/** Entry in `@Module({ exports: [...] })` paired with its resolved constant expression. */
export interface NestModuleExportEntry {
  entry: TSESTree.Expression;
  value: TSESTree.Expression;
}

/**
 * Collects flattened export entries from `@Module({ exports: [...] })` decorators.
 * @param decorator - Class decorator AST node.
 * @param sourceCode - ESLint source code for scope resolution.
 * @returns Flattened `{ entry, value }` entries from `exports`.
 */
export function collectNestModuleExports(
  decorator: TSESTree.Decorator,
  sourceCode: Readonly<TSESLint.SourceCode>,
): NestModuleExportEntry[] {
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

  const results: NestModuleExportEntry[] = [];
  for (const prop of metadata.properties) {
    if (
      prop.type !== AST_NODE_TYPES.Property ||
      ASTUtils.getPropertyName(prop) !== "exports" ||
      (prop.value.type !== AST_NODE_TYPES.ArrayExpression &&
        prop.value.type !== AST_NODE_TYPES.Identifier)
    ) {
      continue;
    }
    const exported = resolveConstExpression(prop.value, sourceCode);
    if (exported.type !== AST_NODE_TYPES.ArrayExpression) {
      continue;
    }
    const entries = [...exported.elements];
    const visited = new Set([exported]);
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
