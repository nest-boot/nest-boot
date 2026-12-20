import type {
  EntityClass,
  EntityMetadata,
  MetadataStorage,
  Platform,
} from "@mikro-orm/core";

import { File } from "../entities/file.entity.js";
import { FileReference } from "../entities/file-reference.entity.js";
import { UserFile } from "../entities/user-file.entity.js";
import { WorkspaceFile } from "../entities/workspace-file.entity.js";
import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";
import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";
import { configureFileMapping } from "./configure-file-mapping.util.js";
import { createFileReferenceSchema } from "./create-file-reference-schema.util.js";
import { createFileSchema } from "./create-file-schema.util.js";

/**
 * Keeps owner registration separate from the file module's key strategy.
 * @param owners - Owners registered by domain modules.
 * @param options - Enabled file ownership scopes.
 * @returns File schemas and discovery hooks.
 */
export function createManagedFileMapping(
  owners: readonly EntityClass<FileReferenceOwner>[],
  options: FileMappingOptions,
) {
  const scopes = {
    user: options.user !== false,
    workspace: options.workspace !== false,
  };
  const ownerClasses = [...new Set(owners)].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  const file = createFileSchema(scopes);
  const reference = createFileReferenceSchema(ownerClasses, scopes);

  const subtypes = [
    ...(scopes.user ? [UserFile] : []),
    ...(scopes.workspace ? [WorkspaceFile] : []),
  ];
  return {
    entities: [file, reference, ...subtypes],
    discovery: {
      afterDiscovered(storage: MetadataStorage, platform: Platform) {
        const usage: EntityMetadata = storage.get(FileReference);
        const ownerTypeColumn = usage.properties.ownerType.fieldNames[0];
        const targets = ownerClasses.map((owner) => storage.get(owner));
        const tables = targets.map((target) => target.tableName);
        if (new Set(tables).size !== tables.length) {
          throw new Error(
            "File reference owners must have distinct table names",
          );
        }
        // PostgreSQL only lists checks that reference a column in constraint_column_usage.
        usage.checks.push({
          name: "file_reference_owner_type_check",
          expression: tables.length
            ? platform.getEnumCheckConstraintExpression(ownerTypeColumn, tables)
            : `${platform.quoteIdentifier(ownerTypeColumn)} = any ('{}'::text[])`,
        });
        const root = storage.get(File);
        configureFileMapping(root, usage, targets, platform, scopes);
        for (const subtype of subtypes) {
          storage.get<File>(subtype).properties.isUsed.formula =
            root.properties.isUsed.formula;
        }
      },
    },
  };
}
