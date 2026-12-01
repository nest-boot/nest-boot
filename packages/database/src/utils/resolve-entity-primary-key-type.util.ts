import {
  type EntityCtor,
  type EntityMetadata,
  EntitySchema,
  MetadataStorage,
} from "@mikro-orm/core";

import type { TenantColumnType } from "../types/tenant-column-type.type.js";
import { normalizeTenantColumnType } from "./normalize-tenant-column-type.util.js";

/**
 * Collects unique primary key properties from a target entity's metadata chain
 * and returns the inferred SQL cast type for a single-column primary key.
 * @param target - Tenant entity constructor.
 * @param explicitType - Optional caller-supplied SQL cast type.
 * @returns Resolved SQL cast type.
 */
export function resolveEntityPrimaryKeyType(
  target: EntityCtor<object>,
  explicitType?: TenantColumnType,
): TenantColumnType {
  const primaryKeys = new Map<string, EntityMetadata["properties"][string]>();
  let current: unknown = target;

  while (
    typeof current === "function" &&
    current !== Function.prototype &&
    current !== Object.prototype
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

  if (explicitType) {
    return explicitType;
  }

  const [pk] = primaryKeys.values();
  const inferred = pk
    ? normalizeTenantColumnType(
        (pk as { columnType?: string }).columnType ??
          pk.columnTypes?.[0] ??
          pk.customType ??
          pk.type,
      )
    : undefined;
  if (inferred) {
    return inferred;
  }

  throw new TypeError(
    `Unable to infer tenant columnType from ${target.name || "tenant entity"} primary key; pass property.columnType explicitly`,
  );
}
