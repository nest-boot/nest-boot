import type { EntityMetadata, Platform } from "@mikro-orm/core";

import type { HistoryDefinition } from "../interfaces/history-definition.interface.js";

/**
 * Builds a single insert-select from the persisted row. The source write holds
 * its row lock until commit, serializing snapshots for the same source. Reading
 * the database includes server defaults, triggers and partially loaded fields.
 * @param platform - SQL platform for identifier quoting.
 * @param source - Discovered source mapping.
 * @param history - Discovered snapshot mapping.
 * @param definition - Tracked properties and scope.
 * @returns SQL accepting the snapshot ID, changed property names as a text array and source ID.
 * @throws {TypeError} If a column or schema cannot be resolved unambiguously.
 */
export function snapshotQuery(
  platform: Platform,
  source: EntityMetadata,
  history: EntityMetadata,
  definition: HistoryDefinition,
) {
  const quote = (name: string) => platform.quoteIdentifier(name);
  const table = (meta: EntityMetadata) => {
    if (meta.schema === "*") {
      throw new TypeError("History requires a fixed table schema");
    }
    return meta.schema
      ? `${quote(meta.schema)}.${quote(meta.tableName)}`
      : quote(meta.tableName);
  };
  const column = (meta: EntityMetadata, key: string) => {
    const names = meta.properties[key]?.fieldNames;
    if (names?.length !== 1) {
      throw new TypeError(
        `History requires one column for ${meta.className}.${key}`,
      );
    }
    return quote(names[0]);
  };
  const { fields, tenant } = definition;
  const copied = tenant ? [tenant, ...fields] : fields;
  const columns = ["id", "source", "changedFields", ...copied].map((key) =>
    column(history, key),
  );
  if (new Set(columns).size !== columns.length) {
    throw new TypeError(`Duplicate snapshot column in ${history.className}`);
  }
  const values = copied.map((key) => `s.${column(source, key)}`);
  const id = column(source, "id");
  return `insert into ${table(history)} (${columns.join(", ")})
    select ?, s.${id}, ?::text[], ${values.join(", ")}
    from ${table(source)} s
    where s.${id} = ?`;
}
