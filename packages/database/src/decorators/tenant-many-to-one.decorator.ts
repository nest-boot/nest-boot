import type { EntityCtor } from "@mikro-orm/core";
import { ManyToOne } from "@mikro-orm/decorators/legacy";
import { snakeCase } from "lodash-es";

import { BaseEntity } from "../entities/base.entity.js";
import type { TenantManyToOneOptions } from "../interfaces/tenant-many-to-one-options.interface.js";
import type { TenantReferentialAction } from "../types/tenant-referential-action.type.js";
import { ensureSharedColumnInsertPatch } from "../utils/ensure-shared-column-insert-patch.util.js";

const VALID_REFERENTIAL_ACTIONS = new Set<string>([
  "cascade",
  "no action",
  "restrict",
]);

/**
 * Declares a tenant-scoped composite `ManyToOne` relation (`ref: true`)
 * targeting a `BaseEntity` subclass and sharing the entity's tenant column so
 * PostgreSQL enforces same-tenant referential integrity.
 * @param entity - Target `BaseEntity` constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying MikroORM `@ManyToOne`.
 */
export function TenantManyToOne<Target extends BaseEntity>(
  entity: () => EntityCtor<Target>,
  options: TenantManyToOneOptions = {},
): PropertyDecorator {
  ensureSharedColumnInsertPatch();

  return (target, propertyKey) => {
    if (typeof propertyKey !== "string") {
      throw new TypeError(
        "TenantManyToOne can only decorate string properties",
      );
    }

    const {
      nullable,
      fieldName,
      tenantFieldName = "tenant_id",
      deleteRule = nullable ? "no action" : undefined,
      updateRule = "no action",
      createForeignKeyConstraint,
      deferMode,
      foreignKeyName,
      index,
      hidden,
      lazy,
      comment,
    } = options;

    for (const [ruleName, ruleValue] of [
      ["deleteRule", deleteRule],
      ["updateRule", updateRule],
    ] as const) {
      if (
        ruleValue !== undefined &&
        !VALID_REFERENTIAL_ACTIONS.has(ruleValue.trim().toLowerCase())
      ) {
        throw new TypeError(
          `TenantManyToOne does not support ${ruleName}: '${ruleValue}' because PostgreSQL would also rewrite the shared tenant column`,
        );
      }
    }

    const ownColumn = fieldName ?? `${snakeCase(propertyKey)}_id`;
    const normalizedDeleteRule =
      deleteRule !== undefined
        ? (deleteRule.trim().toLowerCase() as TenantReferentialAction)
        : undefined;
    const normalizedUpdateRule = updateRule
      .trim()
      .toLowerCase() as TenantReferentialAction;

    ManyToOne(
      () => {
        const resolvedTarget = entity();
        if (
          typeof resolvedTarget !== "function" ||
          (resolvedTarget !== BaseEntity &&
            !(resolvedTarget.prototype instanceof BaseEntity))
        ) {
          throw new TypeError(
            "TenantManyToOne requires a target entity extending BaseEntity",
          );
        }
        return resolvedTarget;
      },
      {
        ref: true,
        // Place the target primary key first for MikroORM scalar relation updates.
        joinColumns: [ownColumn, tenantFieldName],
        columnTypes: ["uuid", "uuid"],
        referencedColumnNames: ["id", tenantFieldName],
        ownColumns: [ownColumn],
        ...(nullable !== undefined ? { nullable } : {}),
        ...(normalizedDeleteRule !== undefined
          ? { deleteRule: normalizedDeleteRule }
          : {}),
        updateRule: normalizedUpdateRule,
        ...(createForeignKeyConstraint !== undefined
          ? { createForeignKeyConstraint }
          : {}),
        ...(deferMode !== undefined ? { deferMode } : {}),
        ...(foreignKeyName !== undefined ? { foreignKeyName } : {}),
        ...(index !== undefined ? { index } : {}),
        ...(hidden !== undefined ? { hidden } : {}),
        ...(lazy !== undefined ? { lazy } : {}),
        ...(comment !== undefined ? { comment } : {}),
      },
    )(target, propertyKey);
  };
}
