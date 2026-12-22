import { type EntityCtor, type Ref } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
} from "@mikro-orm/decorators/legacy";
import {
  BaseEntity,
  getTenantScopes,
  mixinTenant,
  TenantManyToOne,
} from "@nest-boot/database";

import type { HistoryDefinition } from "../interfaces/history-definition.interface.js";
import type { HistoryRecord } from "../interfaces/history-record.interface.js";
import type { HistoryEntity } from "../types/history-entity.type.js";
import type { HistoryKey } from "../types/history-key.type.js";
import type { HistoryOptions } from "../types/history-options.type.js";
import { mapSnapshotProperty } from "./map-snapshot-property.util.js";
import { snapshotProperties } from "./snapshot-properties.util.js";

export const HISTORY_DEFINITION = Symbol("historyDefinition");

type Selection<T extends BaseEntity, O> = O extends {
  include: readonly (infer K)[];
}
  ? Extract<HistoryKey<T>, K>
  : O extends { exclude: readonly (infer K)[] }
    ? Exclude<HistoryKey<T>, K>
    : HistoryKey<T>;

/**
 * Creates an abstract snapshot base. Decorate its concrete subclass with
 * `@Entity()` and register it with `HistoryModule.forFeature`.
 * @template T - Source entity.
 * @template O - Field selection.
 * @param source - Entity whose persisted fields should be captured.
 * @param options - Optional include or exclude list.
 * @returns An independent entity base with a typed source reference.
 * @throws {TypeError} If field selection or tenant isolation cannot be mapped safely.
 */
export function createHistoryEntity<
  T extends BaseEntity,
  const O extends HistoryOptions<T> = HistoryOptions<T>,
>(
  source: EntityCtor<T>,
  options?: O,
): EntityCtor<HistoryEntity<T, Selection<T, O>>> {
  const scopes = getTenantScopes(source);
  const [scope] = scopes;
  if (scopes.length > 1 || scope?.nullable) {
    throw new TypeError(
      `${source.name} history supports at most one non-nullable tenant scope`,
    );
  }
  if (options?.include && options.exclude) {
    throw new TypeError("History include and exclude are mutually exclusive");
  }
  const properties = snapshotProperties(source, scope);
  for (const name of options?.include ?? options?.exclude ?? []) {
    if (!properties.has(name)) {
      throw new TypeError(`Unsupported history field: ${source.name}.${name}`);
    }
  }
  const selected = new Set<string>(options?.include ?? properties.keys());
  for (const name of options?.exclude ?? []) {
    selected.delete(name);
  }
  if (!selected.size) {
    throw new TypeError(`No snapshot fields selected for ${source.name}`);
  }
  const Base: EntityCtor<BaseEntity> = scope
    ? mixinTenant(BaseEntity, {
        property: { name: scope.property, entity: scope.entity },
        policy: scope.variable ? { variable: scope.variable } : false,
      })
    : BaseEntity;
  abstract class Snapshot extends Base implements HistoryRecord<BaseEntity> {
    declare source: Ref<BaseEntity>;
    declare changedFields: string[];
  }
  Object.defineProperty(Snapshot, "name", {
    value: `${source.name}HistoryBase`,
  });
  const target = Snapshot.prototype;
  if (scope) {
    TenantManyToOne(() => source, {
      tenantFieldName: scope.fieldName,
      deleteRule: "cascade",
    })(target, "source");
  } else {
    ManyToOne(() => source, { ref: true, deleteRule: "cascade" })(
      target,
      "source",
    );
  }
  Property({ type: "string[]" })(target, "changedFields");
  for (const [name, prop] of properties) {
    if (selected.has(name)) {
      mapSnapshotProperty(target, name, prop);
    }
  }
  Index({
    columns: [
      ...(scope ? [{ name: scope.property }] : []),
      { name: "source" },
      { name: "createdAt", sort: "desc" },
      { name: "id", sort: "desc" },
    ],
  })(Snapshot);
  Entity({ abstract: true })(Snapshot);
  Reflect.defineMetadata(
    HISTORY_DEFINITION,
    {
      source,
      fields: [...selected],
      tenant: scope?.property,
    } satisfies HistoryDefinition,
    Snapshot,
  );
  return Snapshot as EntityCtor<HistoryEntity<T, Selection<T, O>>>;
}
