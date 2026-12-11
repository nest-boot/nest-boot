import type { Linter } from "eslint";
import type ts from "typescript";

import { findEnclosingPackage } from "../utils/imports.js";

// Dynamic imports expose the whole module rather than individual import names.
export const persistenceModule =
  /^(?:@mikro-orm\u002F.+|@nest-boot\u002F(?:database|graphql-connection))$/;
// Use Unicode escapes for slashes inside esquery regex selectors.
const databaseSource = persistenceModule.toString();
const dynamicDatabaseImportSelector = `ImportExpression:matches([source.value=${databaseSource}], [source.expressions.length=0][source.quasis.0.value.cooked=${databaseSource}])`;
export const dynamicEntryDatabaseImport = {
  selector: dynamicDatabaseImportSelector,
  message:
    "Access persistence and connection queries through a domain service instead of importing database modules dynamically.",
};
export const dynamicSupportDatabaseImport = {
  selector: dynamicDatabaseImportSelector,
  message:
    "Keep utilities and support definitions pure; move persistence queries to a custom EntityRepository and orchestration to a domain service.",
};
const restrictedDatabaseHandlePattern =
  "^(?:[A-Za-z]*(?:EntityManager|EntityRepository|MikroORM)|Repository|Inject(?:EntityManager|Repository|MikroORMs?)|get(?:EntityManager|Repository|MikroORM)Token)$";

const databaseHandleName = new RegExp(restrictedDatabaseHandlePattern);

/**
 * Recognizes an ORM handle even when another module re-exports it under an alias.
 * @param symbol - Resolved TypeScript export.
 * @returns Whether the declaration belongs to a restricted persistence package.
 */
export function isPersistenceHandle(symbol: ts.Symbol): boolean {
  if (
    symbol.name !== "ConnectionManager" &&
    !databaseHandleName.test(symbol.name)
  ) {
    return false;
  }
  return (
    symbol.declarations?.some((decl) => {
      const pkg = findEnclosingPackage(decl.getSourceFile().fileName)?.name;
      return pkg === "@nest-boot/graphql-connection"
        ? symbol.name === "ConnectionManager"
        : (pkg === "@nest-boot/database" || pkg?.startsWith("@mikro-orm/")) &&
            databaseHandleName.test(symbol.name);
    }) ?? false
  );
}

/**
 * Builds `no-restricted-imports` options blocking runtime database and connection handles.
 * @param connectionMessage - Diagnostic shown when importing `ConnectionManager`.
 * @param databaseMessage - Diagnostic shown when importing runtime ORM persistence handles.
 * @returns Rule entry for `no-restricted-imports`.
 */
function createRestrictedDatabaseImportsRule(
  connectionMessage: string,
  databaseMessage: string,
): Linter.RuleEntry {
  return [
    "error",
    {
      paths: [
        {
          name: "@nest-boot/graphql-connection",
          importNames: ["ConnectionManager"],
          message: connectionMessage,
        },
      ],
      // Non-service layers can still use ORM query/reference types in signatures.
      patterns: [
        {
          group: ["@mikro-orm/*", "@nest-boot/database"],
          importNamePattern: restrictedDatabaseHandlePattern,
          message: databaseMessage,
        },
      ],
    },
  ];
}

export const supportRestrictedDatabaseImportsRule =
  createRestrictedDatabaseImportsRule(
    "Keep utilities and support definitions pure; run connection queries in a domain service instead.",
    "Keep utilities and support definitions pure; move database queries to a custom EntityRepository or domain service instead.",
  );

export const entryRestrictedDatabaseImportsRule =
  createRestrictedDatabaseImportsRule(
    "Run connection queries in a domain service instead of importing ConnectionManager in an entry or Mastra class.",
    "Access persistence through a domain service instead of importing database handles in an entry or Mastra class.",
  );
