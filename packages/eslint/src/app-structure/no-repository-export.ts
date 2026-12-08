import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope } from "@typescript-eslint/utils/ts-eslint";

import { resolveConstExpression } from "../structure/resolve-const-expression.js";
import {
  findObjectProperty,
  getOptionalParserServices,
  type OptionalParserServices,
  REPOSITORY_DECORATOR_MODULES,
} from "../utils/database.js";
import {
  isRepositoryClassReference,
  resolveCanonicalClassSymbol,
  resolveReferencedClassName,
} from "../utils/database-repository.js";
import { collectNestModuleExports } from "./module-exports.js";

const REPOSITORY_SOURCE_PATTERN =
  /(?:^|\/)(?:repositories\/[^/]+|[^/]+\.repository(?:\.[cm]?[jt]s)?)$/;

/**
 * Resolves the import source path and imported member name when `node` references an ES import.
 * @param node - Expression inside `@Module({ exports })`.
 * @param source - ESLint source code for scope lookup.
 * @returns Import source and imported symbol name, or null for non-import expressions.
 */
function findImportedBindingInfo(
  node: TSESTree.Expression,
  source: Readonly<TSESLint.SourceCode>,
): { sourcePath: string; importedName: string } | null {
  if (ASTUtils.isIdentifier(node)) {
    const variable = ASTUtils.findVariable(source.getScope(node), node);
    for (const def of variable?.defs ?? []) {
      if (
        def.type !== Scope.DefinitionType.ImportBinding ||
        def.parent.type !== AST_NODE_TYPES.ImportDeclaration
      ) {
        continue;
      }
      const sourcePath = def.parent.source.value;
      if (def.node.type === AST_NODE_TYPES.ImportSpecifier) {
        const importedName =
          def.node.imported.type === AST_NODE_TYPES.Identifier
            ? def.node.imported.name
            : def.node.imported.value;
        return { sourcePath, importedName };
      }
      if (def.node.type === AST_NODE_TYPES.ImportDefaultSpecifier) {
        return { sourcePath, importedName: node.name };
      }
    }
    return null;
  }

  if (
    node.type === AST_NODE_TYPES.MemberExpression &&
    !node.computed &&
    ASTUtils.isIdentifier(node.object) &&
    ASTUtils.isIdentifier(node.property)
  ) {
    const variable = ASTUtils.findVariable(
      source.getScope(node.object),
      node.object,
    );
    for (const def of variable?.defs ?? []) {
      if (
        def.type !== Scope.DefinitionType.ImportBinding ||
        def.parent.type !== AST_NODE_TYPES.ImportDeclaration ||
        def.node.type !== AST_NODE_TYPES.ImportNamespaceSpecifier
      ) {
        continue;
      }
      return {
        sourcePath: def.parent.source.value,
        importedName: node.property.name,
      };
    }
  }

  return null;
}

/**
 * Checks whether an exported provider reference points to a repository class.
 * @param value - Resolved provider expression from `@Module({ exports })`.
 * @param source - ESLint source code for scope lookup.
 * @param filename - Current file path.
 * @param services - Optional TypeScript parser services.
 * @returns Display name of the forbidden repository, or null when allowed.
 */
function resolveExportedRepositoryName(
  value: TSESTree.Expression,
  source: Readonly<TSESLint.SourceCode>,
  filename: string,
  services: OptionalParserServices,
): string | null {
  if (
    isRepositoryClassReference(
      value,
      source,
      filename,
      services,
      REPOSITORY_DECORATOR_MODULES,
    )
  ) {
    return (
      resolveReferencedClassName(value, source, services) ??
      source.getText(value)
    );
  }

  if (services && resolveCanonicalClassSymbol(value, services)) {
    return null;
  }

  const imported = findImportedBindingInfo(value, source);
  if (
    imported &&
    (REPOSITORY_SOURCE_PATTERN.test(imported.sourcePath) ||
      imported.importedName.endsWith("Repository"))
  ) {
    return (
      resolveReferencedClassName(value, source, services) ??
      imported.importedName
    );
  }

  return null;
}

/**
 * Finds the first repository provider referenced directly or via a provider object in an export entry.
 * @param value - Resolved expression inside `@Module({ exports })`.
 * @param source - ESLint source code for scope lookup.
 * @param filename - Current file path.
 * @param services - Optional TypeScript parser services.
 * @returns Repository name if forbidden, or null.
 */
function findForbiddenRepositoryExport(
  value: TSESTree.Expression,
  source: Readonly<TSESLint.SourceCode>,
  filename: string,
  services: OptionalParserServices,
): string | null {
  if (value.type === AST_NODE_TYPES.ObjectExpression) {
    for (const key of ["provide", "useClass", "useExisting"] as const) {
      const prop = findObjectProperty(value, key, source);
      if (!prop) {
        continue;
      }
      const target = resolveConstExpression(prop.value, source);
      const repoName = resolveExportedRepositoryName(
        target,
        source,
        filename,
        services,
      );
      if (repoName) {
        return repoName;
      }
    }
    return null;
  }

  return resolveExportedRepositoryName(value, source, filename, services);
}

/** Forbids domain `@Module({ exports })` arrays from exporting repository providers. */
export const noRepositoryExport: TSESLint.RuleModule<"noRepositoryExport"> = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      noRepositoryExport:
        'Do not export repository "{{name}}" from a domain module. Access another domain through its service instead.',
    },
  },
  create(context) {
    const source = context.sourceCode;
    const services = getOptionalParserServices(source);

    return {
      Decorator(decorator) {
        for (const { entry, value } of collectNestModuleExports(
          decorator,
          source,
        )) {
          const name = findForbiddenRepositoryExport(
            value,
            source,
            context.filename,
            services,
          );
          if (name) {
            context.report({
              node: entry,
              messageId: "noRepositoryExport",
              data: { name },
            });
          }
        }
      },
    };
  },
};
