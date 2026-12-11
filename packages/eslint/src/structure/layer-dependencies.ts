import { resolve, sep } from "node:path";

import {
  AST_NODE_TYPES,
  ESLintUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import ts from "typescript";

import {
  DATABASE_MODULE,
  typeInheritsDatabaseClass,
} from "../utils/database.js";
import {
  isPersistenceHandle,
  persistenceModule,
} from "./persistence-imports.js";
import { getProjectRoot } from "./project-resolution.js";
import { entryRoles, mastraRoles } from "./role-directories.js";

type Dependency =
  | TSESTree.ImportDeclaration
  | TSESTree.ImportExpression
  | TSESTree.TSImportType
  | TSESTree.TSImportEqualsDeclaration
  | TSESTree.ExportNamedDeclaration
  | TSESTree.ExportAllDeclaration;

const repositoryModules = [DATABASE_MODULE, "@mikro-orm/core"];

const supportRoles = new Set([
  "connection-definition",
  "enum",
  "interface",
  "schema",
  "type",
  "util",
]);

/**
 * Checks dependencies on local services, Mastra providers, repositories, and entry points.
 * The application preset handles direct imports with its domain boundary rules.
 * @param preset - Source layout that owns the dependency.
 * @returns The layer dependency rule for this preset.
 */
export function createLayerDependencyRule(
  preset: "app" | "library",
): TSESLint.RuleModule<
  | "entry"
  | "mastra"
  | "service"
  | "subscriber"
  | "repository"
  | "model"
  | "support"
> {
  return {
    meta: {
      type: "problem",
      schema: [],
      messages: {
        entry:
          "This entry imports a database handle, repository, or subscriber. Call a domain service for persistence.",
        mastra:
          "A Mastra provider imports a database handle, repository, subscriber, or application entry. Delegate the operation to a domain service.",
        service:
          "A service cannot depend on a subscriber, controller, resolver, command, processor, or scheduler; move shared domain logic into a service.",
        subscriber:
          "A subscriber cannot depend on a Mastra provider or application entry; keep domain logic in services and persistence hooks in subscribers.",
        repository:
          "A repository cannot depend on a service, subscriber, Mastra provider, or application entry; keep orchestration in services and persistence queries in repositories.",
        model:
          "An entity or DTO cannot depend on a repository, service, subscriber, Mastra provider, or application entry.",
        support:
          "Keep utilities, connection definitions, enums, schemas, interfaces, and types pure; move persistence queries to a custom EntityRepository and orchestration to a domain service.",
      },
    },
    create(context) {
      const sourceRoot = resolve(
        getProjectRoot(context),
        preset === "app" ? "src/app" : "src",
      );
      const sourcePrefix = sourceRoot.split(sep).join("/") + "/";
      const currentRole = context.filename.split(".").at(-2) ?? "";
      const isEntry = entryRoles.has(currentRole);
      const isMastra = mastraRoles.has(currentRole);
      const isService = currentRole === "service";
      const isSubscriber = preset === "app" && currentRole === "subscriber";
      const isRepository = currentRole === "repository";
      const isSupport = supportRoles.has(currentRole);
      const currentMessageId = isEntry
        ? "entry"
        : isMastra
          ? "mastra"
          : isService
            ? "service"
            : isSubscriber
              ? "subscriber"
              : isRepository
                ? "repository"
                : isSupport
                  ? "support"
                  : "model";
      const { program, esTreeNodeToTSNodeMap } =
        ESLintUtils.getParserServices(context);
      const checker = program.getTypeChecker();

      /**
       * Checks the file that declares a symbol or module.
       * @param symbol - A declaration to check against the current layer's restrictions.
       * @returns Whether this layer may not depend on that declaration.
       */
      function isRestricted(symbol: ts.Symbol | undefined): boolean {
        if (
          (isEntry || isMastra) &&
          symbol &&
          symbol.flags & ts.SymbolFlags.Class &&
          !isPersistenceHandle(symbol) &&
          typeInheritsDatabaseClass(
            checker.getDeclaredTypeOfSymbol(symbol),
            checker,
            "EntityRepository",
            repositoryModules,
          )
        ) {
          return true;
        }
        return (
          symbol?.declarations?.some((declaration) => {
            const filename = declaration
              .getSourceFile()
              .fileName.split(sep)
              .join("/");
            const role =
              filename
                .replace(/\.d\.[cm]?ts$/, ".ts")
                .split(".")
                .at(-2) ?? "";
            if (!filename.startsWith(sourcePrefix)) {
              return false;
            }
            const isTargetMastra = preset === "app" && mastraRoles.has(role);
            const isTargetSubscriber =
              (preset === "app" || isEntry || isMastra) &&
              role === "subscriber";
            if (isEntry) {
              return role === "repository" || isTargetSubscriber;
            }
            if (isMastra) {
              return (
                role === "repository" ||
                isTargetSubscriber ||
                entryRoles.has(role)
              );
            }
            if (isService) {
              return entryRoles.has(role) || isTargetSubscriber;
            }
            if (isSubscriber) {
              return isTargetMastra || entryRoles.has(role);
            }
            if (isRepository) {
              return (
                role === "service" ||
                isTargetSubscriber ||
                isTargetMastra ||
                entryRoles.has(role)
              );
            }
            return (
              role === "repository" ||
              role === "service" ||
              isTargetSubscriber ||
              isTargetMastra ||
              entryRoles.has(role)
            );
          }) ?? false
        );
      }

      /**
       * Follows aliases and namespace exports to their original declarations.
       * @param symbol - Imported or re-exported symbol.
       * @param visited - Module symbols already inspected for this dependency.
       * @param checkHandles - Also check for handles imported through a re-export.
       * @returns Whether the symbol points into a restricted layer.
       */
      function pointsToRestricted(
        symbol: ts.Symbol | undefined,
        visited: Set<ts.Symbol>,
        checkHandles: boolean,
      ): boolean {
        if (symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0) {
          symbol = checker.getAliasedSymbol(symbol);
        }
        if (!symbol || visited.has(symbol)) {
          return false;
        }
        if (
          isRestricted(symbol) ||
          (checkHandles && isPersistenceHandle(symbol))
        ) {
          return true;
        }
        if (
          !(symbol.flags & ts.SymbolFlags.Module) ||
          (!checkHandles &&
            !symbol.declarations?.some(
              (declaration) =>
                !program.isSourceFileFromExternalLibrary(
                  declaration.getSourceFile(),
                ),
            ))
        ) {
          return false;
        }
        visited.add(symbol);
        return checker
          .getExportsOfModule(symbol)
          .some((member) => pointsToRestricted(member, visited, checkHandles));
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
        const importEquals =
          node.type === AST_NODE_TYPES.TSImportEqualsDeclaration;
        const source = importEquals
          ? node.moduleReference.type ===
            AST_NODE_TYPES.TSExternalModuleReference
            ? node.moduleReference.expression
            : undefined
          : node.source;
        if (
          !(
            source?.type === AST_NODE_TYPES.Literal &&
            typeof source.value === "string"
          ) &&
          !(
            source?.type === AST_NODE_TYPES.TemplateLiteral &&
            source.expressions.length === 0
          )
        ) {
          return;
        }

        const target = symbolAt(source);
        if (!target) {
          return;
        }
        const specifier =
          source.type === AST_NODE_TYPES.Literal
            ? source.value
            : source.quasis[0].value.cooked;
        // Direct static and dynamic imports already have dedicated import diagnostics.
        const checkHandles =
          (isEntry || isMastra) &&
          (node.type === AST_NODE_TYPES.TSImportType ||
            importEquals ||
            !(
              typeof specifier === "string" && persistenceModule.test(specifier)
            ));
        const visited = new Set<ts.Symbol>();
        let restricted: boolean;
        if (isRestricted(target)) {
          restricted =
            preset === "library" ||
            importEquals ||
            node.type === AST_NODE_TYPES.TSImportType;
        } else if (
          node.type === AST_NODE_TYPES.TSImportType &&
          node.qualifier
        ) {
          const name =
            node.qualifier.type === AST_NODE_TYPES.TSQualifiedName
              ? node.qualifier.right
              : node.qualifier;
          restricted = pointsToRestricted(
            symbolAt(name),
            visited,
            checkHandles,
          );
        } else if (
          importEquals ||
          node.type === AST_NODE_TYPES.TSImportType ||
          node.type === AST_NODE_TYPES.ImportExpression ||
          node.type === AST_NODE_TYPES.ExportAllDeclaration ||
          (node.type === AST_NODE_TYPES.ImportDeclaration &&
            (!(isEntry || isMastra) || node.importKind !== "type") &&
            node.specifiers.some(
              (specifier) =>
                specifier.type === AST_NODE_TYPES.ImportNamespaceSpecifier,
            ))
        ) {
          restricted = checker
            .getExportsOfModule(target)
            .some((member) =>
              pointsToRestricted(member, visited, checkHandles),
            );
        } else {
          restricted = node.specifiers.some((specifier) => {
            const symbol = symbolAt(specifier.local);
            if (
              (isEntry || isMastra) &&
              node.type === AST_NODE_TYPES.ImportDeclaration &&
              (node.importKind === "type" ||
                ("importKind" in specifier &&
                  specifier.importKind === "type")) &&
              symbol &&
              symbol.flags & ts.SymbolFlags.Alias &&
              checker.getAliasedSymbol(symbol).flags & ts.SymbolFlags.Module
            ) {
              // A type-only namespace cannot provide a value for injection.
              // Check its referenced members, including nested qualified names.
              return context.sourceCode
                .getDeclaredVariables(specifier)
                .some((binding) =>
                  binding.references.some(({ identifier }) => {
                    let name: ts.Node = esTreeNodeToTSNodeMap.get(identifier);
                    while (
                      ts.isQualifiedName(name.parent) &&
                      name.parent.left === name
                    ) {
                      name = name.parent;
                    }
                    return pointsToRestricted(
                      checker.getSymbolAtLocation(
                        ts.isQualifiedName(name) ? name.right : name,
                      ),
                      visited,
                      checkHandles,
                    );
                  }),
                );
            }
            return pointsToRestricted(symbol, visited, checkHandles);
          });
        }
        if (restricted) {
          context.report({
            node: source,
            messageId: currentMessageId,
          });
        }
      }

      return {
        ImportDeclaration: check,
        ImportExpression: check,
        TSImportType: check,
        TSImportEqualsDeclaration: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
      };
    },
  };
}
