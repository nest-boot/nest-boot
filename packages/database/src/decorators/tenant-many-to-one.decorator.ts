import type { EntityCtor } from "@mikro-orm/core";
import { ManyToOne } from "@mikro-orm/decorators/legacy";
import { snakeCase } from "lodash-es";

import type { TenantManyToOneOptions } from "../interfaces/tenant-many-to-one-options.interface.js";
import { ensureSharedColumnInsertPatch } from "../utils/ensure-shared-column-insert-patch.util.js";

/**
 * Declares a tenant-scoped composite `ManyToOne` relation (`ref: true`) that
 * shares the entity's tenant column so PostgreSQL enforces same-tenant
 * referential integrity.
 * @param entity - Target entity constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying MikroORM `@ManyToOne`.
 */
export function TenantManyToOne<
  Target extends object,
  Owner extends object = object,
>(
  entity: () => EntityCtor<Target>,
  options: TenantManyToOneOptions<Target, Owner> = {},
): PropertyDecorator {
  ensureSharedColumnInsertPatch();

  return (target, propertyKey) => {
    if (typeof propertyKey !== "string") {
      throw new TypeError(
        "TenantManyToOne can only decorate string properties",
      );
    }

    const {
      fieldName,
      tenantFieldName = "tenant_id",
      referencedColumnName = "id",
      referencedTenantColumnName = tenantFieldName,
      columnTypes = ["uuid", "uuid"],
      deleteRule = options.nullable ? "no action" : undefined,
      updateRule = "no action",
      ...rest
    } = options;

    for (const [ruleName, ruleValue] of [
      ["deleteRule", deleteRule],
      ["updateRule", updateRule],
    ] as const) {
      const normalizedRule = ruleValue?.trim().toLowerCase();
      if (normalizedRule === "set null" || normalizedRule === "set default") {
        throw new TypeError(
          `TenantManyToOne does not support ${ruleName}: '${String(ruleValue)}' because PostgreSQL would also rewrite the shared tenant column`,
        );
      }
    }

    const ownColumn = fieldName ?? `${snakeCase(propertyKey)}_id`;

    ManyToOne(entity, {
      ...rest,
      ref: true,
      // Place the target primary key first for MikroORM scalar relation updates.
      joinColumns: [ownColumn, tenantFieldName],
      columnTypes: [...columnTypes],
      referencedColumnNames: [referencedColumnName, referencedTenantColumnName],
      ownColumns: [ownColumn],
      ...(deleteRule !== undefined ? { deleteRule } : {}),
      updateRule,
    })(target as Owner, propertyKey);
  };
}
