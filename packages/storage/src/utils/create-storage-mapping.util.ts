import {
  type EntityClass,
  EntityMetadata,
  type EntityProperty,
  EntitySchema,
  MetadataStorage,
  type Platform,
  Utils,
} from "@mikro-orm/core";

import type { FileReferenceOwner } from "../interfaces/file-reference-owner.interface.js";
import type { StorageEntities } from "../interfaces/storage-entities.interface.js";
import { FileReference as WorkspaceFileReference } from "../workspace/entities/file-reference.entity.js";
import { configureWorkspaceFileMapping } from "../workspace/utils/configure-workspace-file-mapping.util.js";
import { resolveStorageEntities } from "./resolve-storage-entities.util.js";

/**
 * Creates independent ORM schemas for this registration, with cascading owner and file foreign keys.
 * @param owners - Entity classes registered by feature modules.
 * @param options - Optional replacements for the default entities.
 * @returns ORM entities and their post-discovery mapping for runtime and migration generation.
 */
export function createStorageMapping(
  owners: readonly EntityClass<FileReferenceOwner>[] = [],
  options?: Partial<StorageEntities>,
) {
  const entities = resolveStorageEntities(options);
  const metadata = Object.values(MetadataStorage.getMetadata());
  const ownerClasses = [...new Set(owners)].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );

  /**
   * Materializes the selected base or subclass without mutating global decorator metadata.
   * @param entity - Entity class selected by the application.
   * @returns An isolated copy of its mapping for this registration.
   */
  function concreteSchema(entity: StorageEntities[keyof StorageEntities]) {
    const definition = metadata.find((entry) => entry.class === entity);
    const concrete: EntityMetadata = new EntityMetadata({
      ...Utils.copy(definition, false),
      class: entity,
      className: entity.name,
      name: entity.name,
      abstract: false,
    });
    return EntitySchema.fromMetadata(concrete);
  }
  const file = concreteSchema(entities.File);
  const reference = concreteSchema(entities.FileReference);
  // Retarget the declared relation while preserving its nearest column override.
  let declaringClass = entities.FileReference;
  let fileProperty: EntityProperty | undefined = reference.meta.properties.file;
  while (!fileProperty) {
    declaringClass = Object.getPrototypeOf(
      declaringClass,
    ) as typeof declaringClass;
    fileProperty = metadata.find((entry) => entry.class === declaringClass)
      ?.properties.file;
  }
  reference.meta.properties.file = {
    ...Utils.copy(fileProperty, false),
    entity: () => entities.File,
    ref: true,
    deleteRule: "cascade",
  };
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
    entities: [file, reference],
    discovery: {
      afterDiscovered(storage: MetadataStorage, platform: Platform) {
        const usage: EntityMetadata = storage.get(entities.FileReference);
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
        if (
          entities.FileReference === WorkspaceFileReference ||
          entities.FileReference.prototype instanceof WorkspaceFileReference
        ) {
          configureWorkspaceFileMapping(
            storage.get(entities.File),
            usage,
            targets,
            platform,
          );
        }
      },
    },
  };
}
