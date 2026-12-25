import type { TSESLint } from "@typescript-eslint/utils";

import type { PluginDocs } from "../utils/createRule.js";
import databaseEntityPropertyConfigFromTypes from "./database-entity-property-config-from-types.js";
import databaseEntityPropertyDatetimePrecision from "./database-entity-property-datetime-precision.js";
import databaseEntityPropertyDefiniteAssignment from "./database-entity-property-definite-assignment.js";
import databaseEntityPropertyNoSpread from "./database-entity-property-no-spread.js";
import databaseEntityPropertyOpt from "./database-entity-property-opt.js";
import databaseNoEntityConstruction from "./database-no-entity-construction.js";
import databaseNoFilters from "./database-no-filters.js";
import databaseNoRawSql from "./database-no-raw-sql.js";
import databaseNoRedundantModuleImport from "./database-no-redundant-module-import.js";
import databaseNoRepositoryLookup from "./database-no-repository-lookup.js";
import databaseNoSessionContextMutation from "./database-no-session-context-mutation.js";
import databasePreferRepository from "./database-prefer-repository.js";
import databasePreferUnitOfWork from "./database-prefer-unit-of-work.js";
import databaseRepositoryDefinition from "./database-repository-definition.js";
import dependencyInjectionParameterName from "./dependency-injection-parameter-name.js";
import enumMemberNaming from "./enum-member-naming.js";
import graphqlFieldConfigFromTypes from "./graphql-field-config-from-types.js";
import graphqlFieldDefiniteAssignment from "./graphql-field-definite-assignment.js";
import graphqlNoDirectNestjsImport from "./graphql-no-direct-nestjs-import.js";
import graphqlRequireDescribeEnumType from "./graphql-require-describe-enum-type.js";
import graphqlRequireDescription from "./graphql-require-description.js";
import loggerNoDirectNestjsImport from "./logger-no-direct-nestjs-import.js";
import queueProcessorName from "./queue-processor-name.js";
import queueRequireModuleImport from "./queue-require-module-import.js";
import testLayout from "./test-layout.js";

/** All Nest Boot ESLint rules keyed by `<domain>-<rule>`. */
export const rules: Record<
  string,
  TSESLint.RuleModule<string, readonly unknown[], PluginDocs>
> = {
  "database-entity-property-config-from-types":
    databaseEntityPropertyConfigFromTypes,
  "database-entity-property-datetime-precision":
    databaseEntityPropertyDatetimePrecision,
  "database-entity-property-definite-assignment":
    databaseEntityPropertyDefiniteAssignment,
  "database-entity-property-no-spread": databaseEntityPropertyNoSpread,
  "database-entity-property-opt": databaseEntityPropertyOpt,
  "database-no-entity-construction": databaseNoEntityConstruction,
  "database-no-filters": databaseNoFilters,
  "database-no-raw-sql": databaseNoRawSql,
  "database-no-redundant-module-import": databaseNoRedundantModuleImport,
  "database-no-repository-lookup": databaseNoRepositoryLookup,
  "database-no-session-context-mutation": databaseNoSessionContextMutation,
  "database-prefer-repository": databasePreferRepository,
  "database-prefer-unit-of-work": databasePreferUnitOfWork,
  "database-repository-definition": databaseRepositoryDefinition,
  "dependency-injection-parameter-name": dependencyInjectionParameterName,
  "enum-member-naming": enumMemberNaming,
  "graphql-field-config-from-types": graphqlFieldConfigFromTypes,
  "graphql-field-definite-assignment": graphqlFieldDefiniteAssignment,
  "graphql-no-direct-nestjs-import": graphqlNoDirectNestjsImport,
  "graphql-require-describe-enum-type": graphqlRequireDescribeEnumType,
  "graphql-require-description": graphqlRequireDescription,
  "logger-no-direct-nestjs-import": loggerNoDirectNestjsImport,
  "queue-processor-name": queueProcessorName,
  "queue-require-module-import": queueRequireModuleImport,
  "test-layout": testLayout,
};
