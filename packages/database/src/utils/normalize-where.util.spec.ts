import { isDeepStrictEqual } from "node:util";

import {
  type EntityMetadata,
  type FilterQuery,
  raw,
  ReferenceKind,
  UuidType,
} from "@mikro-orm/core";
import * as fc from "fast-check";

import { normalizeWhere } from "./normalize-where.util.js";

interface Item {
  visible: boolean;
  rank: number;
  title: string;
}

const numeric = {
  kind: ReferenceKind.SCALAR,
  runtimeType: "number",
  columnTypes: ["int"],
};
const uuid = {
  kind: ReferenceKind.SCALAR,
  runtimeType: "string",
  columnTypes: ["uuid"],
};
const metadata = {
  properties: {
    rank: numeric,
    undefined: numeric, // An empty $or must not resolve a missing key to "undefined".
    untyped: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
    visible: { ...numeric, runtimeType: "boolean", columnTypes: ["boolean"] },
    title: { ...numeric, runtimeType: "string", columnTypes: ["varchar(255)"] },
    text: { ...numeric, runtimeType: "string", columnTypes: ["text"] },
    uuid,
    id: { ...uuid, customType: new UuidType() },
    customId: { ...uuid, customType: {} },
    collated: {
      ...numeric,
      runtimeType: "string",
      columnTypes: ["text"],
      collation: "case_insensitive",
    },
    real: { ...numeric, columnTypes: ["real"] },
    relation: { ...numeric, kind: ReferenceKind.MANY_TO_ONE },
    custom: { ...numeric, customType: {} },
    derived: { ...numeric, formula: "random()" },
    transient: { ...numeric, persist: false },
    nested: { ...numeric, embedded: ["address", "number"] },
  },
} as unknown as EntityMetadata<Item>;
const normalize = (where: unknown) =>
  normalizeWhere(where as FilterQuery<Item>, metadata);

it("flattens conjunctions and combines scalar equalities without changing inputs", () => {
  const scope = Object.freeze({ visible: true, rank: 0 });
  const where = {
    $and: [
      scope,
      { $and: [{ title: { $eq: "" } }, { visible: { $eq: true } }, scope] },
    ],
  };
  expect(normalize(where)).toStrictEqual({ visible: true, rank: 0, title: "" });
  expect(normalize({ visible: { $eq: false } })).toStrictEqual({
    visible: false,
  });
});

it("keeps opaque expressions intact alongside scalar restrictions", () => {
  const opaque = [
    { $or: [{ title: "a" }, { text: "b" }] },
    { $or: [] },
    { $or: true },
    { $or: [{ rank: 1 }], visible: false },
    { $or: [{ rank: 1 }, null] },
    { $or: [{ rank: 1 }, { rank: null }] },
    { $not: [{ rank: 1 }] },
    { $or: [{ unknown: 1 }] },
    { $or: [{ relation: 1 }] },
    { $or: [{ uuid: "abc" }] },
    { $or: [{ collated: "abc" }] },
    { $or: [{ [raw("rank")]: 1 }] },
    { $not: { rank: 0 } },
    { $and: [], visible: true },
    { $and: [] },
    { $and: true },
    { [raw("random()")]: { $gt: 0.3 } },
    { rank: { $eq: 1, [Symbol()]: 2 } },
    { rank: { $gte: 1, $lte: 3, $ne: 2 } },
    { rank: { $eq: [1, 2] } },
    { rank: { $in: [1, null] } },
    { rank: { $in: [1, "2"] } },
    { rank: { $in: [1, 2], $gt: 0 } },
    { rank: { $in: [1.5] } },
    { rank: { $in: 1 } },
    { real: { $in: [1, 2] } },
    { uuid: { $in: ["abc"] } },
    { collated: { $in: ["A"] } },
    { title: { $in: [1] } },
    { visible: { $in: [0] } },
    { rank: { $gt: Infinity } },
    { rank: { $gte: "10" } },
    { rank: {} },
    { rank: NaN },
    { rank: null },
    { rank: undefined },
    { rank: true },
    { title: { $lte: 10 } },
    { title: { $eq: null } },
    { unknown: 1 },
    ...["custom", "derived", "transient", "relation", "nested"].map((key) => ({
      [key]: { $eq: 1 },
    })),
    [1, 2],
    "key",
  ];
  for (const clause of opaque) {
    expect(normalize(clause)).toBe(clause);
    const result = normalize({
      $and: [clause, { visible: true }, { visible: true }],
    });
    expect(result).toStrictEqual({ $and: [clause, { visible: true }] });
  }
});

it("folds same-field equalities using the existing membership rules", () => {
  const id = "019abcde-1234-7000-8000-123456789abc";
  expect(
    normalize({
      $and: [
        { $or: [{ visible: true }, { visible: { $eq: false } }] },
        { $or: [{ title: "" }, { title: "a" }, { title: "A" }] },
        { $or: [{ id: id.toUpperCase() }, { id: { $eq: id } }] },
      ],
    }),
  ).toStrictEqual({
    visible: { $in: [false, true] },
    title: { $in: ["", "A", "a"] },
    id: { $in: [id] },
  });
});

it("folds alternatives independently of order and duplicates", async () => {
  const rank = fc.integer({ min: -5, max: 5 });
  const domain = Array.from({ length: 11 }, (_, i) => i - 5);
  await fc.assert(
    fc.property(fc.array(rank, { minLength: 1, maxLength: 12 }), (values) => {
      const branches = values.map((v, i) => ({ rank: i % 2 ? { $eq: v } : v }));
      const original = structuredClone(branches);
      const expected = domain.filter((v) => values.includes(v));
      const result = normalize({ $or: branches });
      return (
        isDeepStrictEqual(result, { rank: { $in: expected } }) &&
        isDeepStrictEqual(branches, original) &&
        isDeepStrictEqual(normalize({ $or: branches.toReversed() }), result) &&
        isDeepStrictEqual(normalize(result), result)
      );
    }),
    { seed: 7357, numRuns: 150 },
  );
});

it("preserves the entire alternative when any branch is unsupported", () => {
  class Value {
    rank = 2;
  }
  for (const branch of [
    {},
    new Value(),
    { rank: 2, visible: true },
    { rank: 2, [Symbol()]: 3 },
    { rank: { $eq: 2, $gt: 3 } },
    { rank: { $in: [2] } },
    { rank: { $gt: 2 } },
    { rank: { $eq: null } },
    { rank: "2" },
    { rank: 2.5 },
    { rank: raw("random()") },
    { $or: [{ rank: 2 }] },
  ]) {
    const where = { $or: [{ rank: 1 }, branch] };
    expect(normalize(where)).toBe(where);
  }
});

it("does not traverse mixed logical objects or class instances", () => {
  class Value {
    rank = 3;
  }
  const mixed = { $and: [{ rank: 2 }], visible: true };
  for (const clause of [mixed, new Value(), { rank: 1, extra: 1 }]) {
    expect(normalize(clause)).toBe(clause);
  }
});

it("retains all restrictions when equality conflicts or a range also applies", () => {
  for (const other of [0, { $gt: 2 }, { $lte: 1 }]) {
    const a = { rank: 1 };
    const b = { rank: other };
    for (const where of [{ $and: [a, b] }, { $and: [b, a] }]) {
      expect(normalize(where)).toStrictEqual(where);
    }
  }
});

it("keeps strict endpoints on ties, including zero and empty intervals", () => {
  expect(
    normalize({ rank: { $gt: 0, $gte: 0, $lt: 0, $lte: 0 } }),
  ).toStrictEqual({ rank: { $gt: 0, $lt: 0 } });
  expect(
    normalize({ rank: { $gte: -1.5, $gt: -1.5, $lte: 1.5, $lt: 1.5 } }),
  ).toStrictEqual({ rank: { $gt: -1.5, $lt: 1.5 } });
});

it("tightens both sides across clauses and ignores weaker comparisons", () => {
  const clauses = [
    { rank: { $gte: -4, $lt: 7 } },
    { rank: { $gt: 0, $lte: 5 } },
    { rank: { $gte: -1, $lt: 8 } },
  ];
  expect(normalize({ $and: clauses })).toStrictEqual({
    rank: { $gt: 0, $lte: 5 },
  });
});

it("preserves numeric membership independently of order and repeated normalization", async () => {
  const endpoint = fc.integer({ min: -8, max: 8 });
  const constraint = fc.tuple(
    fc.constantFrom("$gt", "$gte", "$lt", "$lte"),
    endpoint,
  );
  await fc.assert(
    fc.property(
      fc.array(constraint, { minLength: 1, maxLength: 12 }),
      (terms) => {
        const clauses = terms.map(([op, value]) => ({ rank: { [op]: value } }));
        const where = { $and: clauses };
        const snapshot = structuredClone(where);
        const result = normalize(where);
        const lower = terms.filter(([op]) => op.startsWith("$g"));
        const upper = terms.filter(([op]) => op.startsWith("$l"));
        const min = Math.max(...lower.map(([, v]) => v));
        const max = Math.min(...upper.map(([, v]) => v));
        const bounds: Record<string, number> = {};
        if (lower.length) {
          bounds[
            lower.some(([op, v]) => op === "$gt" && v === min) ? "$gt" : "$gte"
          ] = min;
        }
        if (upper.length) {
          bounds[
            upper.some(([op, v]) => op === "$lt" && v === max) ? "$lt" : "$lte"
          ] = max;
        }
        return (
          isDeepStrictEqual(where, snapshot) &&
          isDeepStrictEqual(normalize(result), result) &&
          isDeepStrictEqual(
            normalize({ $and: [...clauses].reverse() }),
            result,
          ) &&
          isDeepStrictEqual(result, { rank: bounds })
        );
      },
    ),
    { numRuns: 200, seed: 48121 },
  );
});

it("intersects scalar lists in a stable order without changing the input", () => {
  expect(normalize({ title: { $in: ["z", "a", "z"] } })).toStrictEqual({
    title: { $in: ["a", "z"] },
  });
  const first = Object.freeze([10, 1, 2, 2]);
  expect(
    normalize({
      $and: [
        { rank: { $in: first }, title: { $in: ["z", "a", "a", "b"] } },
        { rank: { $in: [2, 10, 3] }, title: { $in: ["b", "a"] } },
        { visible: { $in: [true, false] }, text: { $in: ["a", "a"] } },
        { visible: { $in: [false] } },
      ],
    }),
  ).toStrictEqual({
    rank: { $in: [2, 10] },
    title: { $in: ["a", "b"] },
    visible: { $in: [false] },
    text: { $in: ["a"] },
  });
  expect(
    normalize({ $and: [{ rank: { $in: [1] } }, { rank: { $in: [2] } }] }),
  ).toStrictEqual({ rank: { $in: [] } });
});

it.each(["integer", "smallint", "bigint", "serial"])(
  "intersects %s columns mapped to numbers",
  (column) => {
    const meta = {
      properties: { rank: { ...numeric, columnTypes: [column] } },
    } as unknown as EntityMetadata<Item>;
    expect(
      normalizeWhere(
        { $and: [{ rank: { $in: [1, 2] } }, { rank: { $in: [2, 3] } }] },
        meta,
      ),
    ).toStrictEqual({ rank: { $in: [2] } });
  },
);

it("preserves mixed membership and range comparisons in either order", () => {
  const list = { rank: { $in: [1, 3] } };
  for (const other of [{ rank: 1 }, { rank: { $gt: 1 } }]) {
    for (const clauses of [
      [list, other],
      [other, list],
    ]) {
      const where = { $and: clauses };
      expect(normalize(where)).toStrictEqual(where);
    }
  }
});

it("keeps exactly the values present in every list", async () => {
  const list = fc.array(fc.integer({ min: -5, max: 5 }), { maxLength: 12 });
  await fc.assert(
    fc.property(fc.array(list, { minLength: 1, maxLength: 5 }), (lists) => {
      const expected = Array.from({ length: 11 }, (_, i) => i - 5).filter((x) =>
        lists.every((xs) => xs.includes(x)),
      );
      const where = { $and: lists.map((xs) => ({ rank: { $in: xs } })) };
      const result = normalize(where);
      return (
        isDeepStrictEqual(result, { rank: { $in: expected } }) &&
        isDeepStrictEqual(normalize(result), result)
      );
    }),
    { seed: 3312, numRuns: 150 },
  );
});

it("normalizes direct UUID values and $eq to the same scalar", async () => {
  await fc.assert(
    fc.property(fc.uuid({ version: 7 }), (id) => {
      const upper = id.toUpperCase();
      return (
        isDeepStrictEqual(normalize({ id: upper }), { id }) &&
        isDeepStrictEqual(normalize({ id: { $eq: upper } }), { id }) &&
        isDeepStrictEqual(
          normalize({ $and: [{ id: upper }, { id: { $eq: id } }] }),
          { id },
        ) &&
        isDeepStrictEqual(normalize({ uuid: upper, title: { $eq: upper } }), {
          uuid: id,
          title: upper,
        })
      );
    }),
    { seed: 1031, numRuns: 100 },
  );
});

it("lowercases standard UUIDs only on native UUID columns", () => {
  const id = "019abcde-1234-7000-8000-123456789abc";
  const upper = id.toUpperCase();
  const values = Object.freeze([upper, id]);
  expect(normalize({ id: values })).toStrictEqual({ id: { $in: [id] } });
  expect(normalize({ untyped: upper })).toStrictEqual({ untyped: upper });
  expect(
    normalize({
      id: { $in: values },
      uuid: { $in: values },
      title: { $in: values },
    }),
  ).toStrictEqual({
    id: { $in: [id] },
    uuid: { $in: [id] },
    title: { $in: [upper, id] },
  });
  for (const clause of [
    { customId: upper },
    { untyped: { $in: [upper] } },
    { customId: { $in: [] } },
    { id: { $eq: [upper] } },
    { id: { $eq: "invalid" } },
    { id: upper.replaceAll("-", "") },
    { id: { $eq: `{${upper}}` } },
    { customId: { $in: values } },
    { id: { $in: [id, null] } },
    { id: { $in: [id, "invalid"] } },
    { id: { $in: [id, id.replaceAll("-", "")] } },
    { id: { $in: [id, `{${id}}`] } },
    { id: { $in: upper } },
  ]) {
    expect(normalize(clause)).toBe(clause);
  }
});

it("intersects UUID lists independently of casing, order and duplicates", async () => {
  await fc.assert(
    fc.property(
      fc.uniqueArray(fc.uuid({ version: 7 }), { minLength: 2, maxLength: 10 }),
      fc.boolean(),
      (ids, disjoint) => {
        const [a, b, ...others] = ids;
        const shared = disjoint ? [] : others;
        const left = Object.freeze([a, ...shared, a]);
        const right = Object.freeze(
          [b, ...shared].reverse().map((id) => id.toUpperCase()),
        );
        const where = { $and: [{ id: { $in: left } }, { id: { $in: right } }] };
        const result = normalize(where);
        return (
          isDeepStrictEqual(result, { id: { $in: shared.toSorted() } }) &&
          isDeepStrictEqual(normalize(result), result) &&
          isDeepStrictEqual(
            normalize({ $and: [...where.$and].reverse() }),
            result,
          )
        );
      },
    ),
    { seed: 4739, numRuns: 150 },
  );
});

it("isolates unmergeable fields while canonicalizing equivalent UUID filters", async () => {
  await fc.assert(
    fc.property(
      fc.uuid({ version: 7 }),
      fc.boolean(),
      fc.boolean(),
      (id, inList, late) => {
        const title = { $ne: "archived" };
        const mixed = {
          $and: [
            {
              id: { $eq: id.toUpperCase() },
              ...(!late && { title }),
              rank: { $gt: 0 },
            },
            { rank: { $gte: 2 }, visible: true },
            {
              visible: { $eq: true },
              ...(inList
                ? { id: { $in: [id.toUpperCase()] } }
                : { title: "active" }),
            },
            ...(late ? [{ title }] : []),
          ],
        };
        const original = structuredClone(mixed);
        const result = normalize(mixed);
        const expected = {
          $and: [
            { title },
            ...(inList ? [{ id }] : []),
            {
              rank: { $gte: 2 },
              visible: true,
              ...(inList ? { id: { $in: [id] } } : { id, title: "active" }),
            },
          ],
        };
        return (
          isDeepStrictEqual(result, expected) &&
          isDeepStrictEqual(normalize(result), result) &&
          isDeepStrictEqual(mixed, original)
        );
      },
    ),
    { seed: 144, numRuns: 80 },
  );
});

it("keeps conflicting restrictions without losing independent UUID folding", () => {
  const id = "01945abc-def0-7000-8000-000000000001";
  const input = {
    $and: [{ rank: 1, id: id.toUpperCase() }, { rank: 2 }, { id: { $eq: id } }],
  };
  expect(normalize(input)).toStrictEqual({
    $and: [{ rank: 1 }, { rank: 2, id }],
  });
});
