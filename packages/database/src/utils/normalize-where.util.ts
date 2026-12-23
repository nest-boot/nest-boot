import {
  type EntityKey,
  type EntityMetadata,
  type EntityProperty,
  type FilterQuery,
  ReferenceKind,
  Utils,
} from "@mikro-orm/core";

import { isUuidProperty } from "./is-uuid-property.util.js";
import { normalizeUuid } from "./normalize-uuid.util.js";

type Bound = "$gt" | "$gte" | "$lt" | "$lte";
type Bounds = Partial<Record<Bound, number>>;
type Scalar = string | number | boolean;
type Condition = Scalar | Bounds | Set<Scalar>;

// Only intersect columns whose equality matches JS set membership.
const membershipTypes: Record<string, string> = {
  int: "number",
  integer: "number",
  smallint: "number",
  bigint: "number",
  serial: "number",
  text: "string",
  varchar: "string",
  boolean: "boolean",
};

/**
 * Keeps the tightest endpoint on each side, preferring strict bounds on ties.
 * @param bounds - Owned result for this field.
 * @param operator - Comparison operator.
 * @param value - Finite numeric endpoint.
 */
function tighten(bounds: Bounds, operator: Bound, value: number): void {
  const lower = operator === "$gt" || operator === "$gte";
  const strict = lower ? "$gt" : "$lt";
  const inclusive = lower ? "$gte" : "$lte";
  const current = bounds[strict] ?? bounds[inclusive];
  if (
    current === undefined ||
    (lower ? value > current : value < current) ||
    (value === current && operator === strict)
  ) {
    Reflect.deleteProperty(bounds, operator === strict ? inclusive : strict);
    bounds[operator] = value;
  }
}

/**
 * Reads only scalar comparisons whose shorthand has the same meaning.
 * @param value - Field predicate.
 * @param prop - Mapped property.
 * @returns A scalar, set or numeric bounds, or undefined for opaque predicates.
 */
function readCondition(
  value: unknown,
  prop: EntityProperty,
): Condition | undefined {
  const type = prop.runtimeType;
  const column = prop.columnTypes?.[0];
  const uuid = isUuidProperty(prop);
  if (
    prop.kind !== ReferenceKind.SCALAR ||
    (prop.customType && !uuid) ||
    prop.formula ||
    prop.embedded ||
    prop.persist === false
  ) {
    return undefined;
  }
  if (uuid && Array.isArray(value)) {
    value = { $in: value };
  }
  if (Utils.isPlainObject(value)) {
    const keys = Reflect.ownKeys(value);
    if (keys.length === 1 && keys[0] === "$in") {
      const values: unknown = value.$in;
      if (!column || !Array.isArray(values) || prop.collation) {
        return undefined;
      }
      if (uuid) {
        const ids = values.map((id) => normalizeUuid(id, prop));
        return ids.every((id) => id !== undefined) ? new Set(ids) : undefined;
      }
      return membershipTypes[column.split("(")[0]] === type &&
        values.every(
          (item) =>
            typeof item === type &&
            (type !== "number" || Number.isSafeInteger(item)),
        )
        ? new Set(values)
        : undefined;
    }
    if (keys.length === 1 && keys[0] === "$eq") {
      value = value.$eq;
    } else if (type === "number" && keys.length) {
      const bounds: Bounds = {};
      for (const key of keys) {
        if (
          (key !== "$gt" &&
            key !== "$gte" &&
            key !== "$lt" &&
            key !== "$lte") ||
          !Number.isFinite(value[key])
        ) {
          return undefined;
        }
        tighten(bounds, key, value[key]);
      }
      return bounds;
    }
  }
  if (uuid) {
    return normalizeUuid(value, prop);
  }
  if (
    typeof value === type &&
    (typeof value === "string" ||
      typeof value === "boolean" ||
      Number.isFinite(value))
  ) {
    return value as Condition;
  }
  return undefined;
}

/**
 * @param previous - Accumulated condition owned by the normalizer.
 * @param next - Another condition on the same field.
 * @returns False when the two conditions must remain separate.
 */
function mergeCondition(previous: Condition, next: Condition): boolean {
  if (previous instanceof Set && next instanceof Set) {
    for (const item of previous) {
      if (!next.has(item)) {
        previous.delete(item);
      }
    }
    return true;
  }
  if (previous instanceof Set || next instanceof Set) {
    return false;
  }
  if (typeof previous !== "object" || typeof next !== "object") {
    return previous === next;
  }
  for (const [op, value] of Object.entries(next)) {
    tighten(previous, op as Bound, value);
  }
  return true;
}

/**
 * @param condition - Accumulated condition for one field.
 * @returns A MikroORM predicate with stable list ordering.
 */
function predicate(condition: Condition) {
  if (!(condition instanceof Set)) {
    return condition;
  }
  const items = [...condition];
  return {
    $in:
      typeof items[0] === "number"
        ? items.sort((a, b) => Number(a) - Number(b))
        : items.sort(),
  };
}

/**
 * Folds scalar conjunctions and same-field equality alternatives.
 * @template Entity - Entity being filtered.
 * @param where - Combined MikroORM predicate.
 * @param metadata - Discovered metadata for the target entity.
 * @returns An equivalent predicate without mutating the input.
 */
export function normalizeWhere<Entity extends object>(
  where: NoInfer<FilterQuery<Entity>>,
  metadata: EntityMetadata<Entity>,
): FilterQuery<Entity> {
  const fields = new Map<string, Condition[]>();
  const rest: unknown[] = [];

  /**
   * @param key - Mapped scalar field.
   * @param next - Validated comparison to combine with prior conditions.
   */
  function add(key: string, next: Condition): void {
    const group = fields.get(key);
    if (!group) {
      fields.set(key, [next]);
    } else if (!mergeCondition(group[group.length - 1], next)) {
      group.push(next);
    }
  }

  /**
   * @param branches - Alternatives in a standalone $or.
   * @returns Whether the whole group is a supported membership test.
   */
  function foldAlternatives(branches: unknown[]): boolean {
    let field: string | symbol | undefined;
    const values: unknown[] = [];
    for (const branch of branches) {
      if (!Utils.isPlainObject<Record<PropertyKey, unknown>>(branch)) {
        return false;
      }
      const keys = Reflect.ownKeys(branch);
      field ??= keys[0];
      if (keys.length !== 1 || keys[0] !== field) {
        return false;
      }
      const value = branch[keys[0]];
      values.push(
        Utils.isPlainObject(value) &&
          Reflect.ownKeys(value).length === 1 &&
          Object.hasOwn(value, "$eq")
          ? value.$eq
          : value,
      );
    }
    if (typeof field !== "string") {
      return false;
    }
    const prop = metadata.properties[field as EntityKey<Entity>];
    const next = prop && readCondition({ $in: values }, prop);
    if (!(next instanceof Set)) {
      return false;
    }
    add(field, next);
    return true;
  }

  /**
   * @param clause - A direct conjunct of the input.
   */
  function visit(clause: unknown): void {
    if (!Utils.isPlainObject<Record<PropertyKey, unknown>>(clause)) {
      rest.push(clause);
      return;
    }
    const keys = Reflect.ownKeys(clause);
    const children = clause[keys[0]];
    if (keys.length === 1 && Array.isArray(children)) {
      if (keys[0] === "$and" && children.length) {
        children.forEach(visit);
        return;
      }
      if (keys[0] === "$or" && foldAlternatives(children)) {
        return;
      }
    }
    // Keep logical groups, raw SQL and unmapped expressions intact.
    if (keys.some((key) => !metadata.properties[key as EntityKey<Entity>])) {
      rest.push(clause);
      return;
    }
    for (const key of keys as string[]) {
      const next = readCondition(
        clause[key],
        metadata.properties[key as EntityKey<Entity>],
      );
      if (next === undefined) {
        rest.push({ [key]: clause[key] });
        continue;
      }
      add(key, next);
    }
  }

  visit(where);
  if (!fields.size) {
    return where;
  }
  // Emit separate restrictions in field order so a second pass is stable.
  const merged = Object.fromEntries(
    Array.from(fields, ([key, group]) => {
      const last = group.length - 1;
      for (let i = 0; i < last; i++) {
        rest.push({ [key]: predicate(group[i]) });
      }
      return [key, predicate(group[last])];
    }),
  );
  return (
    rest.length ? { $and: [...rest, merged] } : merged
  ) as FilterQuery<Entity>;
}
