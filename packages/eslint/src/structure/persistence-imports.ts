import type { Linter } from "eslint";
import type ts from "typescript";

import { findEnclosingPackage } from "../utils/imports.js";

// Dynamic imports expose the whole module rather than individual import names.
export const persistenceModule =
  /^(?:@mikro-orm\u002F.+|@nest-boot\u002Fdatabase)$/;
// Use Unicode escapes for slashes inside esquery regex selectors.
const databaseSource = persistenceModule.toString();
const dynamicDatabaseImportSelector = `ImportExpression:matches([source.value=${databaseSource}], [source.expressions.length=0][source.quasis.0.value.cooked=${databaseSource}])`;
export const directConnectionQuery = {
  selector:
    "CallExpression[callee.type='MemberExpression'][callee.object.name=/^[A-Z].*Connection$/][callee.property.name=/^(find|findByParent|count|countByParent)$/]",
  message: "Run connection queries in a domain service.",
};
export const dynamicEntryDatabaseImport = {
  selector: dynamicDatabaseImportSelector,
  message:
    "Dynamic imports expose the entire persistence module. Call a domain service for database or connection queries.",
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
  if (!databaseHandleName.test(symbol.name)) {
    return false;
  }
  return (
    symbol.declarations?.some((decl) => {
      const pkg = findEnclosingPackage(decl.getSourceFile().fileName)?.name;
      return pkg === "@nest-boot/database" || pkg?.startsWith("@mikro-orm/");
    }) ?? false
  );
}

/**
 * Builds `no-restricted-imports` options blocking runtime database handles.
 * @param databaseMessage - Diagnostic shown when importing runtime ORM persistence handles.
 * @returns Rule entry for `no-restricted-imports`.
 */
function createRestrictedDatabaseImportsRule(
  databaseMessage: string,
): Linter.RuleEntry {
  return [
    "error",
    {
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
    "Keep utilities and support definitions pure; move database queries to a custom EntityRepository or domain service instead.",
  );

export const entryRestrictedDatabaseImportsRule =
  createRestrictedDatabaseImportsRule(
    "Move the database operation to a domain service and inject that service into this entry.",
  );
