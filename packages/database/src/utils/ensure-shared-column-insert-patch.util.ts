import {
  type EntityDictionary,
  type EntityMetadata,
  type EntityName,
  type NativeInsertUpdateManyOptions,
  type QueryResult,
  raw,
} from "@mikro-orm/core";
import { AbstractSqlDriver } from "@mikro-orm/sql";

const SHARED_COLUMN_INSERT_PATCHED = Symbol.for(
  "@nest-boot/database/shared-column-insert-patched",
);

const sharedOwnersCache = new WeakMap<EntityMetadata, Map<string, string[]>>();

/**
 * Patches `AbstractSqlDriver.prototype.nativeInsertMany` once so inserts with
 * shared-column composite `ManyToOne` relations (`ownColumns.length < fieldNames.length`)
 * always place the owning single-column property first (defaulting to `raw('default')`
 * when omitted) so PostgreSQL triggers and explicit tenant values work reliably.
 */
export function ensureSharedColumnInsertPatch(): void {
  const proto = AbstractSqlDriver.prototype as AbstractSqlDriver & {
    [SHARED_COLUMN_INSERT_PATCHED]?: boolean;
  };
  if (proto[SHARED_COLUMN_INSERT_PATCHED]) {
    return;
  }
  proto[SHARED_COLUMN_INSERT_PATCHED] = true;

  const getSharedOwners = (meta: EntityMetadata): Map<string, string[]> => {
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
  };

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
