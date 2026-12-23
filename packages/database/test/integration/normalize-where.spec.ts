import { EntitySchema, type FilterQuery, MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import * as fc from "fast-check";

import { BaseEntity } from "../../src/entities/base.entity.js";
import { normalizeWhere } from "../../src/utils/normalize-where.util.js";

class Item extends BaseEntity {
  visible!: boolean;
  rank!: number | null;
}

const schema = new EntitySchema({
  class: Item,
  extends: BaseEntity,
  properties: {
    visible: { type: "boolean" },
    rank: { type: "number", nullable: true },
  },
});

it("returns the same ordered rows before and after folding scalar predicates", async () => {
  const orm = await MikroORM.init({
    driver: PgliteDriver,
    entities: [schema],
    dbName: "memory://",
  });
  try {
    await orm.schema.create();
    const em = orm.em.fork();
    for (const visible of [false, true]) {
      for (const rank of [null, -3, -2, -1, 0, 1, 2, 3]) {
        em.create(Item, { visible, rank });
      }
    }
    await em.flush();
    em.clear();

    const meta = em.getMetadata(Item);
    const ids = async (where: FilterQuery<Item>) =>
      (await em.find(Item, where, { orderBy: { id: "asc" } })).map(
        (row) => row.id,
      );
    const [first, second] = await ids({});
    const equal = {
      $and: [{ id: first }, { id: { $eq: first.toUpperCase() } }],
    };
    expect(normalizeWhere(equal, meta)).toStrictEqual({ id: first });
    expect(await ids(equal)).toEqual([first]);
    const overlapping = {
      $and: [
        { id: { $in: [second, first] } },
        { id: { $in: [first.toUpperCase()] } },
      ],
    };
    const intersection = normalizeWhere(overlapping, meta);
    expect(intersection).toStrictEqual({ id: { $in: [first] } });
    expect(await ids(intersection)).toEqual(await ids(overlapping));
    const compact = {
      $and: [
        { id: { $in: [first] } },
        { id: { $in: [first.replaceAll("-", "")] } },
      ],
    };
    expect(await ids(normalizeWhere(compact, meta))).toEqual([first]);

    const endpoint = fc.integer({ min: -4, max: 4 });
    const list = fc.array(endpoint, { maxLength: 8 });
    await fc.assert(
      fc.property(
        fc.array(endpoint, { minLength: 1, maxLength: 8 }),
        list,
        async (values, allowed) => {
          const alternatives = {
            $or: values.map((v, i) => ({
              rank: i % 2 ? { $eq: v } : v,
            })),
          };
          const where = { $and: [alternatives, { rank: { $in: allowed } }] };
          const normalized = normalizeWhere(where, meta);
          expect(normalized).not.toHaveProperty("$and");
          expect(await ids(normalized)).toEqual(await ids(where));
        },
      ),
      { seed: 8712, numRuns: 60 },
    );
    await fc.assert(
      fc.property(list, list, async (a, b) => {
        const where = { $and: [{ rank: { $in: a } }, { rank: { $in: b } }] };
        const normalized = normalizeWhere(where, meta);
        expect(normalized).not.toHaveProperty("$and");
        expect(await ids(normalized)).toEqual(await ids(where));
      }),
      { seed: 1325, numRuns: 60 },
    );
    await fc.assert(
      fc.property(
        list,
        endpoint,
        endpoint,
        fc.boolean(),
        async (allowed, lower, excluded, visible) => {
          const mixed: FilterQuery<Item> = {
            $and: [
              { rank: { $ne: excluded }, visible: { $eq: visible } },
              { rank: { $in: allowed } },
              { visible, rank: { $gte: lower } },
              { rank: { $gt: lower } },
            ],
          };
          const optimized = normalizeWhere(mixed, meta);
          expect(normalizeWhere(optimized, meta)).toStrictEqual(optimized);
          expect(await ids(optimized)).toEqual(await ids(mixed));
        },
      ),
      { seed: 457, numRuns: 60 },
    );
    const nullable = {
      $and: [{ rank: { $in: [1, null] } }, { rank: { $in: [null, 2] } }],
    };
    expect(await ids(normalizeWhere(nullable, meta))).toEqual(
      await ids(nullable),
    );
    const range = fc.oneof(
      fc.record({ $gt: endpoint }),
      fc.record({ $gte: endpoint }),
      fc.record({ $lt: endpoint }),
      fc.record({ $lte: endpoint }),
    );
    await fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(range, { minLength: 1, maxLength: 8 }),
        async (visible, ranges) => {
          const where: FilterQuery<Item> = {
            $and: [
              { visible },
              {
                $and: [
                  { visible: { $eq: visible } },
                  ...ranges.map((rank) => ({ rank })),
                ],
              },
            ],
          };
          const normalized = normalizeWhere(where, meta);
          expect(normalized).not.toHaveProperty("$and");
          const expected = await ids(where);
          expect(await ids(normalized)).toEqual(expected);
        },
      ),
      { seed: 20261222, numRuns: 100 },
    );
  } finally {
    await orm.close(true);
  }
});
