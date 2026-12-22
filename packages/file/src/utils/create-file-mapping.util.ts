import type { MetadataStorage, Platform } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";

import { File } from "../entities/file.entity.js";
import { UserFile } from "../entities/user-file.entity.js";
import { WorkspaceFile } from "../entities/workspace-file.entity.js";
import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";
import type { FileAttachmentEntity } from "../types/file-attachment-entity.type.js";
import { configureFileMapping } from "./configure-file-mapping.util.js";
import { createFileSchema } from "./create-file-schema.util.js";

/**
 * @param entities - Concrete reference entities.
 * @param options - Enabled file scopes.
 * @returns File metadata and a discovery callback for this connection.
 */
export function createFileMapping(
  entities: readonly FileAttachmentEntity[] = [],
  options: FileMappingOptions = {},
) {
  const references = [...new Set(entities)];
  const file = createFileSchema(options);
  const subtypes = [
    ...(options.user !== false ? [UserFile] : []),
    ...(options.workspace !== false ? [WorkspaceFile] : []),
  ];
  return {
    entities: [file, ...references, ...subtypes],
    discovery: {
      afterDiscovered(storage: MetadataStorage, platform: Platform) {
        const defaultOnCreate =
          storage.find(BaseEntity)?.properties.id.onCreate;
        for (const target of [File, ...subtypes]) {
          const id = storage.get<File>(target).properties.id;
          if (
            id.columnTypes[0] !== "uuid" ||
            (defaultOnCreate && id.onCreate !== defaultOnCreate)
          ) {
            throw new TypeError(
              `${target.name} always uses UUIDv7 primary keys and cannot be configured with primaryKey`,
            );
          }
        }
        const root = storage.get(File);
        configureFileMapping(storage, platform, references);
        for (const subtype of subtypes) {
          storage.get<File>(subtype).properties.used.formula =
            root.properties.used.formula;
        }
      },
    },
  };
}
