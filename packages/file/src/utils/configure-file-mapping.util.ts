import type {
  EntityMetadata,
  MetadataStorage,
  Platform,
} from "@mikro-orm/core";

import { File } from "../entities/file.entity.js";
import { FileUsage } from "../entities/file-usage.entity.js";
import type { FileAttachmentEntity } from "../types/file-attachment-entity.type.js";

/**
 * @param storage - Discovered metadata, including effective column and key types.
 * @param platform - SQL quoting and schema helpers for this connection.
 * @param references - Concrete attachment classes.
 * @throws {TypeError} A registered file relation uses an unavailable scope.
 */
export function configureFileMapping(
  storage: MetadataStorage,
  platform: Platform,
  references: readonly FileAttachmentEntity[],
) {
  const schema =
    platform.getConfig().get("schema") ?? platform.getDefaultSchemaName();
  const quote = (name: string) => platform.quoteIdentifier(name);
  const table = (meta: EntityMetadata) =>
    quote([meta.schema ?? schema, meta.tableName].filter(Boolean).join("."));
  const column = (meta: EntityMetadata, property: string) =>
    quote(meta.properties[property].fieldNames[0]);
  const file = storage.get(File);
  const usage = storage.get(FileUsage);
  // Keep predicates on the native file_id type so each branch can use its index.
  usage.properties.fileId.customType = file.properties.id.customType;
  const parts: string[] = [];
  for (const entity of references) {
    const link = storage.get(entity);
    if (!file.properties[entity.fileScope] || !link.properties.file) {
      throw new TypeError(`Incompatible file scope for ${entity.name}`);
    }
    const fileColumn = column(link, "file");
    link.policies.push({
      name: "attachment_ready_file",
      type: "restrictive",
      roles: ["authenticated"],
      using: "true",
      check: `exists (select 1 from ${table(file)} as asset where asset.${column(file, "id")} = ${quote(link.tableName)}.${fileColumn} and asset.${column(file, "status")} = 'ready' for share of asset)`,
    });
    parts.push(`select ${fileColumn} as file_id from ${table(link)}`);
  }
  const source =
    parts.sort().join(" union all ") ||
    `select ${column(file, "id")} as file_id from ${table(file)} where false`;
  usage.expression = `select refs.file_id, count(*)::integer as reference_count from (${source}) refs group by refs.file_id`;
  file.properties.isUsed.formula = (_columns, origin) =>
    `exists (select 1 from (${source}) refs where refs.file_id = ${origin.alias}.${column(file, "id")})`;
}
