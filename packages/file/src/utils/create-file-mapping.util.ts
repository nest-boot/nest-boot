import {
  type EntityClass,
  type EntityMetadata,
  EntitySchema,
  MetadataStorage,
  type Platform,
  Utils,
} from "@mikro-orm/core";

import type { FileReferenceOwner } from "../interfaces/file-reference-owner.interface.js";
import { File } from "../workspace/entities/file.entity.js";
import { FileReference } from "../workspace/entities/file-reference.entity.js";
import { configureWorkspaceFileMapping } from "../workspace/utils/configure-workspace-file-mapping.util.js";

/**
 * Creates independent ORM schemas for this registration, with cascading owner and file foreign keys.
 * @param owners - Entity classes registered by feature modules.
 * @returns ORM entities and their post-discovery mapping for runtime and migration generation.
 */
export function createFileMapping(
  owners: readonly EntityClass<FileReferenceOwner>[] = [],
) {
  const ownerClasses = [...new Set(owners)].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );

  // Each registration adds its own owner relations to the decorated reference schema.
  const definition = Object.values(MetadataStorage.getMetadata()).find(
    (entry) => entry.class === FileReference,
  );
  if (!definition) {
    throw new Error("Missing FileReference entity metadata");
  }
  const reference = EntitySchema.fromMetadata(Utils.copy(definition, false));
  for (const owner of ownerClasses) {
    reference.addManyToOne(`owner${owner.name}`, owner.name, {
      entity: () => owner,
      ref: true,
      hidden: true,
      nullable: true,
      index: true,
      deleteRule: "cascade",
    });
  }
  return {
    entities: [File, reference],
    discovery: {
      afterDiscovered(storage: MetadataStorage, platform: Platform) {
        const usage: EntityMetadata = storage.get(FileReference);
        const ownerTypeColumn = usage.properties.ownerType.fieldNames[0];
        const ownerType = platform.quoteIdentifier(ownerTypeColumn);
        const ownerId = platform.quoteIdentifier(
          usage.properties.ownerId.fieldNames[0],
        );
        const targets = ownerClasses.map((owner) => storage.get(owner));
        const tables = targets.map((target) => target.tableName);
        if (new Set(tables).size !== tables.length) {
          throw new Error(
            "File reference owners must have distinct table names",
          );
        }
        for (const target of targets) {
          const relation = usage.properties[`owner${target.className}`];
          relation.generated = `(case when ${ownerType} = ${platform.quoteValue(target.tableName)} then ${ownerId} else null end) stored`;
        }
        usage.checks.push({
          name: "file_reference_owner_type_check",
          expression: tables.length
            ? platform.getEnumCheckConstraintExpression(ownerTypeColumn, tables)
            : "false",
        });
        // Recompute the dirty-checking metadata now that the owner columns are generated.
        usage.sync();
        configureWorkspaceFileMapping(
          storage.get(File),
          usage,
          targets,
          platform,
        );
      },
    },
  };
}
