import { EntityManager, MikroORM, PopulateHint } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";
import * as fc from "fast-check";

import {
  type ConnectionResult,
  getConnectionMetadata,
  OrderDirection,
} from "../../src/index.js";
import { encodeCursor } from "../../src/utils/encode-cursor.util.js";
import { Comment, Connection, schema } from "../comment.fixture.js";
import { fixtureId } from "../fixture-id.js";

describe("connection query scope", () => {
  let orm: MikroORM<PgliteDriver>;
  const sql: string[] = [];

  beforeAll(async () => {
    orm = await MikroORM.init({
      driver: PgliteDriver,
      dbName: "memory://",
      entities: [schema],
      populateWhere: PopulateHint.INFER,
      debug: true,
      logger: (message) => {
        if (/select .*from "comment"/i.test(message)) {
          sql.push(message);
        }
      },
    });
    await orm.schema.create();
    const em = orm.em.fork();
    const add = (id: number, parent?: number, visible = true) =>
      em.create(Comment, {
        id: fixtureId(id),
        body: String(id),
        parent: parent ? fixtureId(parent) : null,
        original: null,
        visible,
      });
    for (const id of [1, 2]) {
      add(id);
      add(id * 10, id);
      add(id * 100, id * 10);
      add(id * 100 + 1, id * 10, false);
    }
    await em.flush();
  });

  afterAll(async () => {
    await orm.close(true);
  });

  const run = (test: (em: ReturnType<typeof orm.em.fork>) => Promise<void>) =>
    RequestContext.run(
      async () => {
        const em = orm.em.fork();
        RequestContext.set(EntityManager, em);
        sql.length = 0;
        await test(em);
      },
      { type: "test" },
    );

  it("shares matching concurrent reads but never reuses settled results", async () => {
    await run(async () => {
      const read = () => Connection.find({ first: 2, query: "10" });
      const count = () => Connection.count({ query: "10" });
      await Promise.all([read(), count(), read(), count()]);
      expect(sql).toHaveLength(2);
      await Promise.all([read(), count()]);
      expect(sql).toHaveLength(4);
    });
  });

  it("separates requests even when they are bound to the same manager", async () => {
    await run(async (em) => {
      const read = () =>
        RequestContext.run(
          async () => {
            RequestContext.set(EntityManager, em);
            return await Connection.find({ first: 1 });
          },
          { type: "test" },
        );
      const pages = await Promise.all([read(), read()]);
      expect(pages[0].edges[0].node.id).toEqual(pages[1].edges[0].node.id);
      expect(sql).toHaveLength(2);
    });
  });

  it("keeps different subqueries separate for concurrent pages and counts", async () => {
    await run(async (em) => {
      const ids = (id: number) =>
        em
          .createQueryBuilder(Comment)
          .select("id")
          .where({ id: { $lte: fixtureId(id) } });
      const pages = await Promise.all(
        [1, 2].map((id) =>
          Connection.find(
            { first: 1 },
            { where: { $and: [{ id: { $in: ids(id) } }] } },
          ),
        ),
      );
      const counts = await Promise.all(
        [1, 2].map((id) =>
          Connection.count({ filter: { id: { $in: ids(id) } } }),
        ),
      );
      expect(pages.map((page) => page.edges[0].node.body)).toEqual(["1", "2"]);
      expect(counts.map((count) => count.count)).toEqual([1, 2]);
      expect(sql).toHaveLength(4);
    });
  });

  it("keeps each parent's subquery for both pages and counts", async () => {
    await run(async (em) => {
      const read = async (id: number) => {
        const parent = em.getReference(Comment, fixtureId(id));
        const options = () => ({
          where: {
            id: {
              $in: em
                .createQueryBuilder(Comment)
                .select("id")
                .where({ id: fixtureId(id * 10) }),
            },
          },
        });
        const [page, count] = await Promise.all([
          Connection.findByParent(parent, "parent", { first: 1 }, options()),
          Connection.countByParent(parent, "parent", {}, options()),
        ]);
        return [page.edges[0]?.node.body, count.count];
      };
      expect(await Promise.all([read(1), read(2)])).toEqual([
        ["10", 1],
        ["20", 1],
      ]);
      expect(sql).toHaveLength(4);
    });
  });

  it("still batches matching compiled SQL fragments", async () => {
    await run(async (em) => {
      const read = (id: number) =>
        Connection.findByParent(
          em.getReference(Comment, fixtureId(id)),
          "parent",
          { first: 1 },
          {
            where: {
              id: {
                $in: em
                  .createQueryBuilder(Comment)
                  .select("id")
                  .where({ visible: true })
                  .toRaw(),
              },
            },
          },
        );
      const pages = await Promise.all([read(1), read(2)]);
      expect(pages.map((page) => page.edges[0].node.body)).toEqual([
        "10",
        "20",
      ]);
      expect(sql).toHaveLength(1);
      expect(sql[0]).toMatch(/join lateral/i);
    });
  });

  it("populates whole collections even when the ORM infers filters by default", async () => {
    const options = {
      where: { responses: { visible: true } },
      populate: ["responses"] as const,
    };
    await run(async () => {
      const page = await Connection.find({ first: 1 }, options);
      expect(page.edges[0].node.responses.length).toBe(2);
    });
    const read = (em: EntityManager, id: number) =>
      Connection.findByParent(
        em.getReference(Comment, fixtureId(id)),
        "parent",
        { first: 1 },
        options,
      );
    await run(async (em) => {
      const page = await read(em, 1);
      expect(page.edges[0].node.responses.length).toBe(2);
    });
    await run(async (em) => {
      const pages = await Promise.all([read(em, 1), read(em, 2)]);
      expect(pages.map((page) => page.edges[0].node.responses.length)).toEqual([
        2, 2,
      ]);
      expect(sql[0]).toMatch(/join lateral/i);
      expect(sql).toHaveLength(2);
    });
  });

  it("rejects an explicit populateWhere instead of silently dropping a restriction", async () => {
    await run(async () => {
      const options = {
        populate: ["responses"] as const,
        populateWhere: { responses: { visible: true } },
      };
      await expect(Connection.find({ first: 1 }, options)).rejects.toThrow(
        "populateWhere",
      );
      expect(sql).toHaveLength(0);
    });
  });

  it("rejects inferred populate paths at runtime", async () => {
    await run(async () => {
      await expect(
        Connection.find({ first: 1 }, { populate: ["$infer" as never] }),
      ).rejects.toThrow("$infer");
      expect(sql).toHaveLength(0);
    });
  });
  it("shares default and nullable arguments for top-level and parent pages", async () => {
    await run(async (em) => {
      const args = {
        first: 1,
        last: null,
        filter: null,
        query: "  ",
        after: null,
        orderBy: { field: "id", direction: OrderDirection.DESC },
      } as const;
      const a = em.getReference(Comment, fixtureId(1));
      const b = em.getReference(Comment, fixtureId(2));
      const pages = await Promise.all([
        Connection.find({ first: 1 }),
        Connection.find(args),
        Connection.findByParent(a, "parent", args),
        Connection.findByParent(b, "responses", { first: 1 }),
      ]);
      expect(pages[0]).toEqual(pages[1]);
      expect(pages.slice(2).map((p) => p.edges[0].node.body)).toEqual([
        "10",
        "20",
      ]);
      expect(sql).toHaveLength(2);
    });
  });

  it("counts by search and filter even when callers pass full page arguments", async () => {
    await run(async (em) => {
      const a = em.getReference(Comment, fixtureId(10));
      const b = em.getReference(Comment, fixtureId(20));
      const args = { first: 5, query: null, filter: { visible: true } };
      const counts = await Promise.all([
        Connection.countByParent(a, "parent", args),
        Connection.countByParent(b, "parent", { filter: { visible: true } }),
        Connection.countByParent(b, "parent", {}),
        Connection.count(args),
        Connection.count({ filter: { visible: true } }),
      ]);
      expect(counts.map((c) => c.count)).toEqual([1, 1, 2, 6, 6]);
      expect(sql).toHaveLength(3);
    });
  });

  it("batches excluded scalars without loading the excluded column", async () => {
    await run(async (em) => {
      const pages = await Promise.all(
        [10, 20].map((id) =>
          Connection.findByParent(
            em.getReference(Comment, fixtureId(id)),
            "parent",
            { first: 1 },
            { exclude: ["body"] },
          ),
        ),
      );
      expect(pages.map((p) => p.edges[0].node.id)).toEqual([
        fixtureId(101),
        fixtureId(201),
      ]);
      expect(pages.every((p) => p.edges[0].node.body === undefined)).toBe(true);
      expect(sql).toHaveLength(1);
      expect(sql[0]).not.toContain('"body"');
    });
  });

  it("keeps a hidden grouping key out of the result while batching", async () => {
    await run(async (em) => {
      const pages = await Promise.all(
        [10, 20, 1, 10].map((id) =>
          Connection.findByParent(
            em.getReference(Comment, fixtureId(id)),
            "parent",
            { first: 1 },
            { exclude: ["parent"] },
          ),
        ),
      );
      expect(pages.map((p) => p.edges[0].node.body)).toEqual([
        "101",
        "201",
        "10",
        "101",
      ]);
      expect(pages.every((p) => p.edges[0].node.parent === undefined)).toBe(
        true,
      );
      expect(sql).toHaveLength(2);
      expect(sql[0]).toContain("lateral");
    });
  });

  it.each(["first", "last"] as const)(
    "shares %s aliases while preserving cursors and page boundaries",
    async (side) => {
      await run(async (em) => {
        const page = (id: number, size: number) =>
          Connection.findByParent(
            em.getReference(Comment, fixtureId(id)),
            "parent",
            { [side]: size },
          );
        const calls = [
          [10, 1],
          [20, 2],
          [10, 2],
          [20, 1],
          [10, 1],
        ];
        const expected = [];
        for (const [id, size] of calls) {
          expected.push(await page(id, size));
        }
        sql.length = 0;
        const results = await Promise.all(
          calls.map(([id, size]) => page(id, size)),
        );
        expect(results).toEqual(expected);
        expect(sql).toHaveLength(1);
        expect(sql[0]).toMatch(/join lateral .*limit 3/i);
      });
    },
  );

  it("does not overfetch other parents or share invalid page sizes", async () => {
    await run(async (em) => {
      const page = (id: number, first: number) =>
        Connection.findByParent(
          em.getReference(Comment, fixtureId(id)),
          "parent",
          { first },
        );
      const [small, large] = await Promise.all([
        page(10, 1),
        page(20, 100),
        expect(page(10, 0)).rejects.toThrow("first"),
      ]);
      expect(small.edges).toHaveLength(1);
      expect(large.edges).toHaveLength(2);
      expect(sql).toHaveLength(2);
      expect(sql.some((q) => q.includes("limit 2"))).toBe(true);
    });
  });
  const snapshot = ({ edges, pageInfo }: ConnectionResult<Comment>) => ({
    nodes: edges.map((edge) => [edge.node.id, edge.cursor]),
    pageInfo,
  });

  it("matches individual reads across mixed alias sizes, cursors and empty parents", async () => {
    await run(async (em) => {
      await fc.assert(
        fc.property(
          fc.array(
            fc.tuple(
              fc.constantFrom(10, 20, 100),
              fc.integer({ min: 1, max: 3 }),
            ),
            { minLength: 2, maxLength: 9 },
          ),
          fc.boolean(),
          fc.boolean(),
          fc.constantFrom(0, 100, 101, 200, 201, 300),
          async (calls, forward, asc, boundary) => {
            const cursor = encodeCursor({ id: fixtureId(boundary) });
            const read = ([id, size]: [number, number]) =>
              Connection.findByParent(
                em.getReference(Comment, fixtureId(id)),
                "responses",
                {
                  ...(forward
                    ? { first: size, after: cursor }
                    : { last: size, before: cursor }),
                  orderBy: {
                    field: "id",
                    direction: asc ? OrderDirection.ASC : OrderDirection.DESC,
                  },
                },
              );
            const expected = [];
            const sizes = new Map<number, number>();
            for (const call of calls) {
              expected.push(await read(call));
              sizes.set(call[0], Math.max(sizes.get(call[0]) ?? 0, call[1]));
            }
            em.clear();
            sql.length = 0;
            expect((await Promise.all(calls.map(read))).map(snapshot)).toEqual(
              expected.map(snapshot),
            );
            expect(sql).toHaveLength(new Set(sizes.values()).size);
          },
        ),
        { numRuns: 32, seed: 12345 },
      );
    });
  });

  it("slices the last edge from a larger backward page before a cursor", async () => {
    await run(async () => {
      const before = encodeCursor({ id: fixtureId(2) });
      const read = (last: number) => Connection.find({ last, before });
      const expected = snapshot(await read(1));
      sql.length = 0;
      const [large, small] = await Promise.all([read(4), read(1)]);
      expect(large.edges).toHaveLength(4);
      expect(snapshot(small)).toEqual(expected);
      expect(sql).toHaveLength(1);
    });
  });

  it("separates concurrent boundaries, sort directions and paging directions", async () => {
    await run(async () => {
      const cursor = encodeCursor({ id: fixtureId(100) });
      const calls = [
        { first: 1 },
        { last: 1 },
        { first: 1, after: cursor },
        { last: 1, before: cursor },
        { first: 1, orderBy: { field: "id", direction: OrderDirection.ASC } },
      ] as const;
      const pages = await Promise.all(
        calls.map((args) => Connection.find(args)),
      );
      expect(pages.map((page) => page.edges[0].node.body)).toEqual([
        "201",
        "1",
        "20",
        "101",
        "1",
      ]);
      expect(sql).toHaveLength(calls.length);
    });
  });

  it("batches equivalent final conditions and parses a search once per dispatch", async () => {
    const parse = vi.spyOn(
      getConnectionMetadata(Connection).filterQuerySchema,
      "parse",
    );
    try {
      await run(async (em) => {
        const query = { query: "visible:true" };
        const filter = { filter: { visible: true } };
        const options = { where: { visible: true } };
        const a = em.getReference(Comment, fixtureId(10));
        const b = em.getReference(Comment, fixtureId(20));
        const [pages, counts] = await Promise.all([
          Promise.all([
            Connection.findByParent(a, "parent", { first: 1, ...query }),
            Connection.findByParent(b, "parent", { first: 1, ...filter }),
            Connection.findByParent(a, "parent", { first: 1 }, options),
            Connection.findByParent(b, "parent", { first: 1, ...query }),
          ]),
          Promise.all([
            Connection.countByParent(a, "parent", filter),
            Connection.countByParent(b, "parent", {}, options),
            Connection.countByParent(a, "parent", query),
            Connection.countByParent(b, "parent", query),
          ]),
        ]);
        const bodies = pages.map((p) => p.edges[0].node.body);
        expect(bodies).toEqual(["100", "200", "100", "200"]);
        expect(counts.map((c) => c.count)).toEqual([1, 1, 1, 1]);
        expect(sql).toHaveLength(2);
        expect(parse).toHaveBeenCalledTimes(1);
        await Connection.count(query);
        expect(parse).toHaveBeenCalledTimes(2);
      });
    } finally {
      parse.mockRestore();
    }
  });
});
