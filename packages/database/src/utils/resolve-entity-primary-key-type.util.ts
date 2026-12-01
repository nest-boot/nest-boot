import {
  type EntityCtor,
  type EntityMetadata,
  EntitySchema,
  MetadataStorage,
  t,
} from "@mikro-orm/core";

import type { TenantColumnType } from "../types/tenant-column-type.type.js";

const TENANT_COLUMN_TYPES = new Map<unknown, TenantColumnType>([
  [t.uuid, "uuid"],
  ["uuid", "uuid"],
  [t.integer, "integer"],
  ["integer", "integer"],
  ["int", "integer"],
  ["number", "integer"],
  [t.bigint, "bigint"],
  ["bigint", "bigint"],
  [t.text, "text"],
  [t.string, "text"],
  ["text", "text"],
  ["string", "text"],
]);

const inferredPkTypeCache = new WeakMap<EntityCtor<object>, TenantColumnType>();

/**
 * Validates that a target entity has a single-column primary key and resolves
 * the SQL cast type from `rawColumnType` or the entity's primary key metadata.
 * @param target - Tenant entity constructor.
 * @param rawColumnType - Optional caller-supplied `property.columnType`.
 * @returns Resolved SQL cast type.
 */
export function resolveEntityPrimaryKeyType(
  target: EntityCtor<object>,
  rawColumnType?: string,
): TenantColumnType {
  let explicitType: TenantColumnType | undefined;
  if (rawColumnType !== undefined) {
    explicitType = TENANT_COLUMN_TYPES.get(rawColumnType);
    if (!explicitType) {
      throw new TypeError(`Unsupported tenant columnType: ${rawColumnType}`);
    }
  }

  const cachedInferred = inferredPkTypeCache.get(target);
  if (cachedInferred) {
    return explicitType ?? cachedInferred;
  }

  const primaryKeys = new Map<string, EntityMetadata["properties"][string]>();
  let current: unknown = target;

  while (
    typeof current === "function" &&
    current !== Function.prototype &&
    current !== Object.prototype &&
    primaryKeys.size <= 1
  ) {
    const schemaMeta = EntitySchema.REGISTRY.get(current)?.meta;
    const decoratorMeta = Object.hasOwn(current, MetadataStorage.META_SYMBOL)
      ? (current as unknown as Record<symbol, EntityMetadata | undefined>)[
          MetadataStorage.META_SYMBOL
        ]
      : undefined;

    for (const meta of [schemaMeta, decoratorMeta]) {
      if (!meta) {
        continue;
      }
      for (const propName of Object.keys(meta.properties)) {
        if (primaryKeys.has(propName)) {
          continue;
        }
        const descriptor = Object.getOwnPropertyDescriptor(
          meta.properties,
          propName,
        );
        const prop = descriptor?.value as
          | EntityMetadata["properties"][string]
          | undefined;
        if (prop?.primary) {
          primaryKeys.set(propName, prop);
        }
      }
    }

    current = Object.getPrototypeOf(current);
  }

  if (primaryKeys.size > 1) {
    throw new TypeError(
      `mixinTenant does not support composite primary keys on ${target.name || "tenant entity"}`,
    );
  }

  const [pk] = primaryKeys.values();
  const inferred = pk
    ? TENANT_COLUMN_TYPES.get(
        (pk as { columnType?: string }).columnType ??
          pk.columnTypes?.[0] ??
          pk.customType ??
          pk.type,
      )
    : undefined;
  if (inferred) {
    inferredPkTypeCache.set(target, inferred);
    return explicitType ?? inferred;
  }

  if (explicitType) {
    return explicitType;
  }

  throw new TypeError(
    `Unable to infer tenant columnType from ${target.name || "tenant entity"} primary key; pass property.columnType explicitly`,
  );
}
