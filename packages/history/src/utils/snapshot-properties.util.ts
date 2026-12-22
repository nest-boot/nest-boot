import {
  type EntityCtor,
  type EntityMetadata,
  type EntityProperty,
  EntitySchema,
  MetadataStorage,
  ReferenceKind,
  Type,
} from "@mikro-orm/core";
import { BaseEntity, type TenantScope } from "@nest-boot/database";

const reserved = new Set([
  "id",
  "createdAt",
  "updatedAt",
  "source",
  "actor",
  "changedFields",
]);

/**
 * Reads both schema mixins and legacy decorators before ORM discovery.
 * @param source - Concrete entity to inspect.
 * @param scope - Scope whose policy will be recreated.
 * @returns Persisted, single-column properties, with derived declarations taking precedence.
 * @throws {TypeError} If the source has policies that cannot be safely reproduced.
 */
export function snapshotProperties(
  source: EntityCtor<BaseEntity>,
  scope?: TenantScope,
) {
  const properties = new Map<string, EntityProperty>();
  let policies = 0;
  let current: unknown = source;
  while (typeof current === "function" && current !== BaseEntity) {
    const meta =
      EntitySchema.REGISTRY.get(current)?.meta ??
      (Object.hasOwn(current, MetadataStorage.META_SYMBOL)
        ? (current as unknown as Record<symbol, EntityMetadata>)[
            MetadataStorage.META_SYMBOL
          ]
        : undefined);
    if (meta) {
      policies += meta.policies?.length ?? 0;
      for (const name of Object.keys(meta.properties)) {
        if (name !== scope?.property && !properties.has(name)) {
          properties.set(name, meta.properties[name]);
        }
      }
    }
    current = Object.getPrototypeOf(current);
  }
  if (policies !== (scope?.variable ? 1 : 0)) {
    throw new TypeError(
      `Cannot reproduce custom row-level policies for ${source.name} history`,
    );
  }
  for (const [name, prop] of properties) {
    if (
      reserved.has(name) ||
      prop.hidden ||
      prop.primary ||
      prop.persist === false ||
      prop.formula ||
      prop.generated ||
      prop.getter ||
      Type.isMappedType(prop.type) ||
      (prop.fieldNames?.length ?? 0) > 1 ||
      (prop.joinColumns?.length ?? 0) > 1 ||
      (prop.kind &&
        prop.kind !== ReferenceKind.SCALAR &&
        prop.kind !== ReferenceKind.MANY_TO_ONE &&
        !(prop.kind === ReferenceKind.ONE_TO_ONE && !prop.mappedBy))
    ) {
      properties.delete(name);
    }
  }
  return properties;
}
