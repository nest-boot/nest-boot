import type { MikroORM, SqlSchemaGenerator } from "@mikro-orm/sql";

import { sharedColumnOwners } from "./shared-column-owners.util.js";

/**
 * Keeps driver-specific DDL and lifecycle behavior while restoring the
 * column definitions that MikroORM overwrites when adding a composite FK.
 * @param Base - Schema generator supplied by the SQL driver.
 * @returns Schema generator registered on the current ORM instance.
 */
export function mixinSharedColumnSchemaGenerator(
  Base: typeof SqlSchemaGenerator,
): typeof SqlSchemaGenerator {
  return class extends Base {
    static override register(orm: MikroORM): void {
      orm.config.registerExtension(
        "@mikro-orm/schema-generator",
        () => new this(orm.em),
      );
    }

    override getTargetSchema(schema?: string, includeWildcardSchema = false) {
      const target = super.getTargetSchema(schema, includeWildcardSchema);
      for (const meta of this.getOrderedMetadata(
        schema,
        includeWildcardSchema,
      )) {
        const owners = sharedColumnOwners(meta);
        if (!owners.size) {
          continue;
        }
        const namespace =
          meta.schema === "*" ? target.name : (meta.schema ?? target.name);
        const table = target.getTable(`${namespace}.${meta.tableName}`);
        for (const prop of owners) {
          const column = table?.getColumn(prop.fieldNames[0]);
          if (column) {
            column.comment = prop.comment;
            column.default =
              prop.defaultRaw === undefined
                ? undefined
                : (this.helper.normalizeDefaultValue(
                    prop.defaultRaw,
                    prop.length,
                  ) as string);
          }
        }
      }
      return target;
    }
  };
}
