import { createRequire } from "node:module";
import path from "node:path";

import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope } from "@typescript-eslint/utils/ts-eslint";
import * as ts from "typescript";

import { resolveConstExpression } from "../structure/resolve-const-expression.js";
import { createRule } from "../utils/createRule.js";
import { getImportedName } from "../utils/imports.js";

export default createRule({
  name: "database-no-redundant-module-import",
  meta: {
    type: "suggestion",
    docs: {
      description:
        "disallow the direct DatabaseModule import when a feature registration already provides it",
      recommended: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      redundant:
        "Remove the direct DatabaseModule import. The feature registration already re-exports it.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    const isImport = (node: TSESTree.Node, pkg: string, name: string) =>
      (!ASTUtils.isIdentifier(node) ||
        !!ASTUtils.findVariable(source.getScope(node), node)?.defs.length) &&
      getImportedName(source, pkg, node) === name;
    const isDatabaseModule = (node: TSESTree.Node) =>
      isImport(node, "@nest-boot/database", "DatabaseModule");
    const isFeature = (entry: TSESTree.Node | null) =>
      entry?.type === AST_NODE_TYPES.CallExpression &&
      entry.callee.type === AST_NODE_TYPES.MemberExpression &&
      ["forFeature", "forFeatureAsync"].includes(
        ASTUtils.getPropertyName(entry.callee) ?? "",
      ) &&
      isDatabaseModule(entry.callee.object);

    const mayExportDatabaseModule = (
      entry: TSESTree.ArrayExpression["elements"][number],
    ) => {
      if (!entry || entry.type === AST_NODE_TYPES.SpreadElement) {
        return true;
      }
      const value = resolveConstExpression(entry, source);
      if (value.type !== AST_NODE_TYPES.Identifier || isDatabaseModule(value)) {
        return true;
      }
      if (
        ASTUtils.findVariable(source.getScope(value), value)?.defs[0]?.type ===
        Scope.DefinitionType.ClassName
      ) {
        return false;
      }
      const services = source.parserServices;
      const checker = services?.program?.getTypeChecker();
      if (!services?.esTreeNodeToTSNodeMap || !checker) {
        return true;
      }
      const symbol = checker.getSymbolAtLocation(
        services.esTreeNodeToTSNodeMap.get(value),
      );
      if (!symbol || !(symbol.flags & ts.SymbolFlags.Alias)) {
        return true;
      }
      const target = checker.getAliasedSymbol(symbol);
      return (
        target.name === "DatabaseModule" ||
        !(target.flags & ts.SymbolFlags.Class)
      );
    };
    return {
      Decorator({ expression: call }) {
        if (
          call.type !== AST_NODE_TYPES.CallExpression ||
          !isImport(call.callee, "@nestjs/common", "Module")
        ) {
          return;
        }
        const metadata = call.arguments[0];
        if (metadata?.type !== AST_NODE_TYPES.ObjectExpression) {
          return;
        }
        let imports: TSESTree.ArrayExpression | undefined;
        for (const prop of metadata.properties) {
          if (prop.type === AST_NODE_TYPES.SpreadElement) {
            return;
          }
          const name = ASTUtils.getPropertyName(prop);
          if (name === null) {
            return;
          }
          if (
            name === "imports" &&
            prop.value.type === AST_NODE_TYPES.ArrayExpression
          ) {
            imports = prop.value;
          }
          // Nest requires a direct import when this module itself re-exports DatabaseModule.
          if (
            name === "exports" &&
            (prop.value.type !== AST_NODE_TYPES.ArrayExpression ||
              prop.value.elements.some(mayExportDatabaseModule))
          ) {
            return;
          }
        }
        if (!imports?.elements.some(isFeature)) {
          return;
        }
        // Resolve from the consumer so a mixed-version workspace can lint each package safely.
        if (
          !imports.elements.some((entry) => entry && isDatabaseModule(entry))
        ) {
          return;
        }
        try {
          const require = createRequire(
            path.resolve(context.cwd, context.physicalFilename),
          );
          const manifest = require("@nest-boot/database/package.json") as {
            nestBoot?: { featureReexportsDatabaseModule?: boolean };
          };
          if (manifest.nestBoot?.featureReexportsDatabaseModule !== true) {
            return;
          }
        } catch {
          return;
        }
        for (const entry of imports.elements) {
          if (!entry || !isDatabaseModule(entry)) {
            continue;
          }
          context.report({
            node: entry,
            messageId: "redundant",
            fix(fixer) {
              const before = source.getTokenBefore(entry);
              const after = source.getTokenAfter(entry);
              if (
                !before ||
                !after ||
                !["[", ","].includes(before.value) ||
                ![",", "]"].includes(after.value)
              ) {
                return null;
              }
              const range: [number, number] =
                before.value === ","
                  ? [before.range[0], entry.range[1]]
                  : [
                      entry.range[0],
                      source.getTokenAfter(after, { includeComments: true })
                        ?.range[0] ?? after.range[1],
                    ];
              if (
                source
                  .getCommentsInside(imports)
                  .some(
                    (comment) =>
                      comment.range[0] >= range[0] &&
                      comment.range[0] < range[1],
                  )
              ) {
                return null;
              }
              return fixer.removeRange(range);
            },
          });
        }
      },
    };
  },
});
