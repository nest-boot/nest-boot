import { type EntityProperty, MikroORM, ReferenceKind } from "@mikro-orm/core";
import { GraphQLSchemaTransformer } from "@nest-boot/graphql";
import { Injectable } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { type GraphQLSchema, isInterfaceType, isObjectType } from "graphql";

import { CONNECTION_DEFINITION_EXTENSION } from "./graphql-connection.constants.js";
import type { ConnectionClass } from "./types/connection-class.type.js";
import { getConnectionMetadata } from "./utils/get-connection-metadata.util.js";
import { getSortableFields } from "./utils/get-sortable-fields.util.js";

/** Checks the connections exposed by this schema against its application's final ORM mappings. */
@Injectable()
export class ConnectionOrderValidator extends GraphQLSchemaTransformer {
  constructor(private readonly moduleRef: ModuleRef) {
    super();
  }

  /**
   * @param schema - The active application's schema.
   * @returns The schema unchanged.
   * @throws {Error} If a configured sort field cannot supply a cursor value.
   */
  override transform(schema: GraphQLSchema): GraphQLSchema {
    const connections = new Set<ConnectionClass<object>>();
    for (const type of Object.values(schema.getTypeMap())) {
      if (!isObjectType(type) && !isInterfaceType(type)) {
        continue;
      }
      for (const field of Object.values(type.getFields())) {
        const definition = field.args.find((arg) => arg.name === "filter")
          ?.extensions[CONNECTION_DEFINITION_EXTENSION];
        if (typeof definition === "function") {
          connections.add((definition as () => ConnectionClass<object>)());
        }
      }
    }

    // Enum-only schemas do not need a database.
    if (!connections.size) {
      return schema;
    }
    const { em } = this.moduleRef.get(MikroORM, { strict: false });
    for (const connection of connections) {
      const { entityClass, fieldOptionsMap } =
        getConnectionMetadata(connection);
      const entity = em.getMetadata(entityClass);
      const properties: Record<string, EntityProperty> = entity.properties;
      for (const [field, key] of getSortableFields(fieldOptionsMap)) {
        const property = properties[key];
        if (
          property?.kind !== ReferenceKind.SCALAR ||
          property.lazy ||
          property.formula ||
          property.persist === false
        ) {
          throw new Error(
            `Cannot order by ${entity.className}.${key}. Use a persisted, non-lazy scalar property or remove sortable: true from "${field}".`,
          );
        }
        if (property.runtimeType === "Date") {
          const precision = /^timestamp(?:tz)?\s*\(\s*(\d+)\s*\)/i.exec(
            property.columnTypes[0],
          )?.[1];
          if (Number(precision ?? property.length ?? property.precision) > 3) {
            throw new Error(
              `Cannot order by ${entity.className}.${key}. Date cursors require millisecond precision or coarser. Use timestamptz(3) or remove sortable: true.`,
            );
          }
        }
        if (
          fieldOptionsMap.get(field)?.type === "date" &&
          property.columnTypes[0] !== "date"
        ) {
          throw new Error(
            `Cannot order by ${entity.className}.${key} as a calendar date. Use a PostgreSQL date column or change the field type.`,
          );
        }
      }
    }
    return schema;
  }
}
