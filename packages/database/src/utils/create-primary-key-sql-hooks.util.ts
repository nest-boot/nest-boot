import {
  type EntityCtor,
  type EntityMetadata,
  type MetadataStorage,
  type Platform,
  t,
} from "@mikro-orm/core";

import type { PrimaryKeyTypeResolver } from "../types/primary-key-type-resolver.type.js";
import { buildTenantDefaultSql } from "./build-tenant-default-sql.util.js";
import { getTenantScopes } from "./get-tenant-scopes.util.js";
import { rendererFactories } from "./with-primary-key-type.util.js";

/**
 * @returns Per-connection hooks for policies, triggers and tenant defaults.
 */
export function createPrimaryKeySqlHooks() {
  const metadataByEntity = new WeakMap<
    EntityCtor<object>,
    { meta: EntityMetadata; platform: Platform }
  >();
  const resolvePrimaryKeyType: PrimaryKeyTypeResolver = (target) => {
    const mapping = metadataByEntity.get(target);
    const column = mapping?.meta.properties.id?.columnTypes?.[0];
    const type = column && mapping.platform.getMappedType(column);
    if (type instanceof t.uuid) {
      return "uuid";
    }
    if (type instanceof t.bigint) {
      return "bigint";
    }
    throw new TypeError(
      `Unsupported primary key type for ${target.name}.id: ${column ?? "unknown"}`,
    );
  };

  /**
   * @template T - Callback type.
   * @param value - Policy or trigger callback.
   * @returns A connection-bound callback for SQL created by withPrimaryKeyType.
   */
  function bindPrimaryKeyType<T extends object>(value: T): T {
    const factory = rendererFactories.get(value);
    return factory ? (factory(resolvePrimaryKeyType) as T) : value;
  }

  return {
    onMetadata(meta: EntityMetadata, platform: Platform) {
      metadataByEntity.set(meta.class, { meta, platform });
      for (const policy of meta.policies) {
        if (typeof policy.using === "function") {
          policy.using = bindPrimaryKeyType(policy.using);
        }
        if (typeof policy.check === "function") {
          policy.check = bindPrimaryKeyType(policy.check);
        }
      }
      for (const trigger of meta.triggers) {
        if (typeof trigger.body === "function") {
          trigger.body = bindPrimaryKeyType(trigger.body);
        }
      }
    },
    afterDiscovered(metadata: MetadataStorage) {
      for (const meta of metadata) {
        for (const scope of getTenantScopes(meta.class)) {
          if (scope.variable) {
            meta.properties[scope.property].defaultRaw = buildTenantDefaultSql(
              scope.variable,
              resolvePrimaryKeyType(scope.entity()),
            );
          }
        }
      }
    },
  };
}
