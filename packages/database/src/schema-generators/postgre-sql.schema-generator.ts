import { SqlSchemaGenerator } from "@mikro-orm/sql";

import { mixinSharedColumnSchemaGenerator } from "../utils/mixin-shared-column-schema-generator.util.js";

/** PostgreSQL generator preserving the metadata of shared foreign-key columns. */
export class PostgreSqlSchemaGenerator extends mixinSharedColumnSchemaGenerator(
  SqlSchemaGenerator,
) {}
