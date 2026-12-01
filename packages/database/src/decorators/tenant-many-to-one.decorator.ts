import {
  type EntityCtor,
  type EntityDictionary,
  type EntityMetadata,
  type EntityName,
  type NativeInsertUpdateManyOptions,
  type QueryResult,
  raw,
} from "@mikro-orm/core";
import { ManyToOne } from "@mikro-orm/decorators/legacy";
import { AbstractSqlDriver } from "@mikro-orm/sql";
import { snakeCase } from "lodash-es";

import type { TenantManyToOneOptions } from "../interfaces/tenant-many-to-one-options.interface.js";

const SHARED_COLUMN_INSERT_PATCHED = Symbol.for(
  "@nest-boot/database/shared-column-insert-patched",
);

const sharedOwnersCache = new WeakMap<EntityMetadata, Map<string, string[]>>();

/**
 * Resolves and caches the mapping from composite shared-column relations to
 * their single-column owning properties for `meta`.
 * @param meta - Concrete or root MikroORM entity metadata.
 * @returns Cached map of composite relation property names to owner property names.
 */
function getSharedOwners(meta: EntityMetadata): Map<string, string[]> {
  const cached = sharedOwnersCache.get(meta);
  if (cached) {
    return cached;
  }

  const sharedOwners = new Map<string, string[]>();
  for (const prop of meta.props) {
    if (
      !prop.ownColumns?.length ||
      !prop.fieldNames?.length ||
      prop.fieldNames.length <= prop.ownColumns.length
    ) {
      continue;
    }
    const owners: string[] = [];
    for (const col of prop.fieldNames) {
      if (prop.ownColumns.includes(col)) {
        continue;
      }
      const owner = meta.props.find(
        (candidate) =>
          candidate.name !== prop.name &&
          candidate.fieldNames?.length === 1 &&
          candidate.fieldNames[0] === col,
      );
      if (owner) {
        owners.push(owner.name);
      }
    }
    if (owners.length > 0) {
      sharedOwners.set(prop.name, owners);
    }
  }

  sharedOwnersCache.set(meta, sharedOwners);
  return sharedOwners;
}

/**
 * Patches `AbstractSqlDriver.prototype.nativeInsertMany` once so inserts with
 * shared-column composite `ManyToOne` relations (`ownColumns.length < fieldNames.length`)
 * always place the owning single-column property first (defaulting to `raw('default')`
 * when omitted) so PostgreSQL triggers and explicit tenant values work reliably.
 */
function ensureSharedColumnInsertPatch(): void {
  const proto = AbstractSqlDriver.prototype as AbstractSqlDriver & {
    [SHARED_COLUMN_INSERT_PATCHED]?: boolean;
  };
  if (proto[SHARED_COLUMN_INSERT_PATCHED]) {
    return;
  }
  proto[SHARED_COLUMN_INSERT_PATCHED] = true;

  const original = Object.getOwnPropertyDescriptor(proto, "nativeInsertMany")
    ?.value as ((...args: unknown[]) => unknown) | undefined;
  if (typeof original !== "function") {
    return;
  }
  proto.nativeInsertMany = function patchedNativeInsertMany<T extends object>(
    this: AbstractSqlDriver,
    entityName: EntityName<T>,
    data: EntityDictionary<T>[],
    options?: NativeInsertUpdateManyOptions<T>,
    transform?: (sql: string) => string,
  ): Promise<QueryResult<T>> {
    const invoke = (rows: EntityDictionary<T>[]): Promise<QueryResult<T>> =>
      Reflect.apply(original, this, [
        entityName,
        rows,
        options,
        transform,
      ]) as Promise<QueryResult<T>>;

    if (data.length === 0) {
      return invoke(data);
    }

    const entityMeta = this.metadata.get(entityName);
    const meta: EntityMetadata =
      entityMeta.inheritanceType === "tpt" ? entityMeta : entityMeta.root;

    const sharedOwners = getSharedOwners(meta);
    if (sharedOwners.size === 0) {
      return invoke(data);
    }

    let changed = false;
    const normalizedData = data.map((row) => {
      const record = row as Record<string, unknown>;
      const requiredOwners = new Set<string>();
      for (const [relName, owners] of sharedOwners) {
        if (relName in record && !Array.isArray(record[relName])) {
          for (const owner of owners) {
            requiredOwners.add(owner);
          }
        }
      }
      if (requiredOwners.size === 0) {
        return row;
      }
      changed = true;
      const reordered: Record<string, unknown> = {};
      for (const owner of requiredOwners) {
        reordered[owner] =
          owner in record && record[owner] !== undefined
            ? record[owner]
            : raw("default");
      }
      for (const [key, value] of Object.entries(record)) {
        if (!requiredOwners.has(key)) {
          reordered[key] = value;
        }
      }
      return reordered as (typeof data)[number];
    });

    return invoke(changed ? normalizedData : data);
  };
}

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
      if (ruleValue === "set null" || ruleValue === "set default") {
        throw new TypeError(
          `TenantManyToOne does not support ${ruleName}: '${ruleValue}' because PostgreSQL would also rewrite the shared tenant column`,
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
