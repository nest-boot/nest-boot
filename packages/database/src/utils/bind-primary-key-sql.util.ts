import type { EntityMetadata } from "@mikro-orm/core";

import type { PrimaryKeyResolver } from "../types/primary-key-resolver.type.js";
import { renderers, tenantDefaults } from "./primary-key-sql.util.js";

/**
 * Binds type-aware SQL on this connection before inheritance and SQL generation.
 * @param meta - The discovered entity or mixin.
 * @param resolve - Lookup for configured storage types.
 */
export function bindPrimaryKeySql(
  meta: EntityMetadata,
  resolve: PrimaryKeyResolver,
): void {
  /**
   * @template T - Original metadata value.
   * @param value - Policy or trigger callback, literal SQL or raw expression.
   * @returns The original value or a type-specific callback.
   */
  function bind<T>(value: T): T {
    return typeof value === "function"
      ? ((renderers.get(value)?.(resolve) as T | undefined) ?? value)
      : value;
  }
  for (const policy of meta.policies) {
    if (policy.using) {
      policy.using = bind(policy.using);
    }
    if (policy.check) {
      policy.check = bind(policy.check);
    }
  }
  for (const trigger of meta.triggers) {
    if (trigger.body) {
      trigger.body = bind(trigger.body);
    }
  }
  tenantDefaults.get(meta.class)?.(meta, resolve);
}
