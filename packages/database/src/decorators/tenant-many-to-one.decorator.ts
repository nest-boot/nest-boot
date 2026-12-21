import type { EntityCtor } from "@mikro-orm/core";
import { Index, ManyToOne } from "@mikro-orm/decorators/legacy";
import { snakeCase } from "lodash-es";

import { BaseEntity } from "../entities/base.entity.js";
import type { TenantManyToOneOptions } from "../interfaces/tenant-many-to-one-options.interface.js";
import type { TenantReferentialAction } from "../types/tenant-referential-action.type.js";

const VALID_REFERENTIAL_ACTIONS = new Set<string>([
  "cascade",
  "no action",
  "restrict",
]);

/**
 * Maps a single-column Ref and enforces tenant isolation through a separate
 * composite constraint on the same columns.
 * @param entity - Target `BaseEntity` constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying MikroORM `@ManyToOne`.
 */
export function TenantManyToOne<Target extends BaseEntity>(
  entity: () => EntityCtor<Target>,
  options: TenantManyToOneOptions = {},
): PropertyDecorator {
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
      deleteRule = "no action",
      updateRule = "no action",
      createForeignKeyConstraint = true,
      deferMode,
      foreignKeyName,
      index,
      hidden,
      lazy,
      comment,
    } = options;

    const ownColumn = fieldName ?? `${snakeCase(propertyKey)}_id`;
    const normalizeRule = (name: string, rule: TenantReferentialAction) => {
      const normalized = rule.trim().toLowerCase();
      if (!VALID_REFERENTIAL_ACTIONS.has(normalized)) {
        throw new TypeError(
          `TenantManyToOne does not support ${name}: '${rule}' because PostgreSQL would also rewrite the shared tenant column`,
        );
      }
      return normalized as TenantReferentialAction;
    };
    const onDelete = normalizeRule("deleteRule", deleteRule);
    const onUpdate = normalizeRule("updateRule", updateRule);

    const targetEntity = () => {
      const resolved = entity();
      if (
        typeof resolved !== "function" ||
        (resolved !== BaseEntity && !(resolved.prototype instanceof BaseEntity))
      ) {
        throw new TypeError(
          "TenantManyToOne requires a target entity extending BaseEntity",
        );
      }
      return resolved;
    };

    // Collection loading and writes use the target's single primary key.
    ManyToOne(targetEntity, {
      ref: true,
      fieldName: ownColumn,
      createForeignKeyConstraint: false,
      nullable,
      hidden,
      lazy,
      comment,
    })(target, propertyKey);

    if (!createForeignKeyConstraint && !index) {
      return;
    }

    // Map the existing columns for DDL. Keep normal hydration so a later
    // flush does not treat an unloaded key as a change to null.
    const constraint = `__${propertyKey}TenantConstraint__`;
    ManyToOne(targetEntity, {
      mapToPk: true,
      hidden: true,
      nullable: true,
      joinColumns: [ownColumn, tenantFieldName],
      referencedColumnNames: ["id", tenantFieldName],
      deleteRule: onDelete,
      updateRule: onUpdate,
      createForeignKeyConstraint,
      deferMode,
      foreignKeyName,
      // MikroORM takes the column comment from the last mapping in the schema.
      comment,
    })(target, constraint);

    if (index) {
      // A property-level index on a multi-column relation loses its custom name.
      Index<Record<string, unknown>, string>({
        type: "btree",
        name: typeof index === "string" ? index : undefined,
      })(target as Record<string, unknown>, constraint);
    }
  };
}
