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

const sharedOwnersCache = new WeakMap<
  EntityMetadata,
  Map<string, { name: string; column: string; tupleIndex: number }[]>
>();

/**
 * Patches `AbstractSqlDriver.prototype.nativeInsertMany` once so inserts with
 * shared-column composite `ManyToOne` relations (`ownColumns.length < fieldNames.length`)
 * always place the owning single-column property first (defaulting to `undefined` so
 * the driver emits SQL `DEFAULT` before custom-type conversion) so PostgreSQL triggers
 * and explicit tenant values work reliably.
 */
export function ensureSharedColumnInsertPatch(): void {
  const proto = AbstractSqlDriver.prototype as AbstractSqlDriver & {
    [SHARED_COLUMN_INSERT_PATCHED]?: boolean;
  };
  if (proto[SHARED_COLUMN_INSERT_PATCHED]) {
    return;
  }
  proto[SHARED_COLUMN_INSERT_PATCHED] = true;

  const getSharedOwners = (
    meta: EntityMetadata,
  ): Map<string, { name: string; column: string; tupleIndex: number }[]> => {
    const cached = sharedOwnersCache.get(meta);
    if (cached) {
      return cached;
    }

    const sharedOwners = new Map<
      string,
      { name: string; column: string; tupleIndex: number }[]
    >();
    for (const prop of meta.props) {
      if (
        !prop.ownColumns?.length ||
        !prop.fieldNames?.length ||
        prop.fieldNames.length <= prop.ownColumns.length
      ) {
        continue;
      }
      const owners: { name: string; column: string; tupleIndex: number }[] = [];
      prop.fieldNames.forEach((col, tupleIndex) => {
        if (prop.ownColumns?.includes(col)) {
          return;
        }
        const owner = meta.props.find(
          (candidate) =>
            candidate.name !== prop.name &&
            candidate.fieldNames?.length === 1 &&
            candidate.fieldNames[0] === col,
        );
        if (owner) {
          owners.push({ name: owner.name, column: col, tupleIndex });
        }
      });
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

    const entityMeta = this.getMetadata().get(entityName);
    const meta: EntityMetadata =
      entityMeta.inheritanceType === "tpt" ? entityMeta : entityMeta.root;

    const sharedOwners = getSharedOwners(meta);
    if (sharedOwners.size === 0) {
      return invoke(data);
    }

    let changed = false;
    const normalizedData = data.map((row) => {
      const record = row as Record<string, unknown>;
      let touchesSharedRelation = false;
      for (const relName of sharedOwners.keys()) {
        if (relName in record) {
          touchesSharedRelation = true;
          break;
        }
      }
      if (!touchesSharedRelation) {
        return row;
      }

      const keys = Object.keys(record);
      let needsRewrite = false;
      for (const [relName, owners] of sharedOwners) {
        const relIndex = keys.indexOf(relName);
        if (relIndex === -1) {
          continue;
        }
        for (const owner of owners) {
          const ownerIndex = keys.indexOf(owner.name);
          if (
            ownerIndex === -1 ||
            ownerIndex > relIndex ||
            record[owner.name] === undefined ||
            (owner.column !== owner.name && owner.column in record)
          ) {
            needsRewrite = true;
            break;
          }
        }
        if (needsRewrite) {
          break;
        }
      }
      if (!needsRewrite) {
        return row;
      }

      const requiredOwners = new Map<string, unknown>();
      const consumedColumns = new Set<string>();
      for (const [relName, owners] of sharedOwners) {
        if (!(relName in record)) {
          continue;
        }
        const relValue = record[relName];
        const tuple = Array.isArray(relValue)
          ? relValue.some(Array.isArray)
            ? relValue.flat(Infinity)
            : (relValue as unknown[])
          : undefined;
        for (const owner of owners) {
          if (!requiredOwners.has(owner.name)) {
            const explicitValue =
              owner.name in record && record[owner.name] !== undefined
                ? record[owner.name]
                : owner.column in record
                  ? record[owner.column]
                  : undefined;
            if (owner.column !== owner.name && owner.column in record) {
              consumedColumns.add(owner.column);
            }
            requiredOwners.set(owner.name, explicitValue);
          }
          if (
            requiredOwners.get(owner.name) === undefined &&
            tuple?.[owner.tupleIndex] !== undefined
          ) {
            requiredOwners.set(owner.name, tuple[owner.tupleIndex]);
          }
        }
      }

      changed = true;
      const reordered: Record<string, unknown> = {};
      for (const [ownerName, ownerValue] of requiredOwners) {
        reordered[ownerName] =
          ownerValue !== undefined
            ? ownerValue
            : meta.properties[ownerName]?.customType
              ? undefined
              : raw("default");
      }
      for (const key of keys) {
        if (!requiredOwners.has(key) && !consumedColumns.has(key)) {
          reordered[key] = record[key];
        }
      }
      return reordered as (typeof data)[number];
    });

    return invoke(changed ? normalizedData : data);
  };
}
