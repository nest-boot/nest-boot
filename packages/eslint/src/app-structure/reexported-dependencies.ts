import { relative, resolve, sep } from "node:path";

import {
  AST_NODE_TYPES,
  ESLintUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import ts from "typescript";

import { entryRoles } from "../structure/role-directories.js";
import { getAppRoot } from "./app-resolution.js";

type Dependency =
  | TSESTree.ImportDeclaration
  | TSESTree.ImportExpression
  | TSESTree.ExportNamedDeclaration
  | TSESTree.ExportAllDeclaration;

export const reexportedDependencies: TSESLint.RuleModule<"service" | "model"> =
  {
    meta: {
      type: "problem",
      schema: [],
      messages: {
        service:
          "A service cannot depend on an application entry through a re-export.",
        model:
          "An entity or DTO cannot depend on a service or an application entry through a re-export.",
      },
    },
    create(context) {
      const appDirectory = resolve(getAppRoot(context), "src/app");
      const [, directory] = relative(appDirectory, context.filename).split(sep);
      const appPrefix = appDirectory.split(sep).join("/") + "/";
      const isModel = directory === "entities" || directory === "dtos";
      const { program, esTreeNodeToTSNodeMap } =
        ESLintUtils.getParserServices(context);
      const checker = program.getTypeChecker();

      /**
       * Checks the file that declares a symbol or module.
       * @param symbol - A declaration to check against the current layer's restrictions.
       * @returns Whether this layer may not depend on that declaration.
       */
      function isRestricted(symbol: ts.Symbol | undefined): boolean {
        return (
          symbol?.declarations?.some((declaration) => {
            const filename = declaration
              .getSourceFile()
              .fileName.split(sep)
              .join("/");
            const role = filename.split(".").at(-2) ?? "";
            return (
              filename.startsWith(appPrefix) &&
              (entryRoles.has(role) || (isModel && role === "service"))
            );
          }) ?? false
        );
      }

      /**
       * Follows a symbol alias to the original declaration.
       * @param symbol - Imported or re-exported symbol.
       * @returns Whether the symbol points into a restricted layer.
       */
      function pointsToRestricted(symbol: ts.Symbol | undefined): boolean {
        if (symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0) {
          symbol = checker.getAliasedSymbol(symbol);
        }
        return isRestricted(symbol);
      }

      /**
       * Resolves the TypeScript symbol for a dependency or binding node.
       * @param node - Node reported by the ESLint parser.
       * @returns The TypeScript symbol when available.
       */
      function symbolAt(node: TSESTree.Node): ts.Symbol | undefined {
        return checker.getSymbolAtLocation(esTreeNodeToTSNodeMap.get(node));
      }

      /**
       * Checks symbols reached through a file that re-exports them.
       * @param node - Import or export with an external source.
       */
      function check(node: Dependency): void {
        const { source } = node;
        if (
          source?.type !== AST_NODE_TYPES.Literal ||
          typeof source.value !== "string"
        ) {
          return;
        }

        const target = symbolAt(source);
        // The file-level rule reports direct dependencies.
        if (!target || isRestricted(target)) {
          return;
        }

        const usesAllExports =
          node.type === AST_NODE_TYPES.ImportExpression ||
          node.type === AST_NODE_TYPES.ExportAllDeclaration ||
          node.specifiers.some(
            (specifier) =>
              specifier.type === AST_NODE_TYPES.ImportNamespaceSpecifier,
          );
        const hasRestrictedExport = usesAllExports
          ? checker.getExportsOfModule(target).some(pointsToRestricted)
          : node.specifiers.some((specifier) =>
              pointsToRestricted(symbolAt(specifier.local)),
            );

        if (hasRestrictedExport) {
          context.report({
            node: source,
            messageId: isModel ? "model" : "service",
          });
        }
      }

      return {
        ImportDeclaration: check,
        ImportExpression: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
      };
    },
  };
