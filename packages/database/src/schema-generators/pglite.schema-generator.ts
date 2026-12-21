import { PgliteSchemaGenerator as BasePgliteSchemaGenerator } from "@mikro-orm/pglite";

import { mixinSharedColumnSchemaGenerator } from "../utils/mixin-shared-column-schema-generator.util.js";

/** Retains PGlite's single-database create and drop semantics. */
export class PgliteSchemaGenerator extends mixinSharedColumnSchemaGenerator(
  BasePgliteSchemaGenerator,
) {}
