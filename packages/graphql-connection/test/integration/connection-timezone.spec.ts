import { EntityManager, MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { REQUEST, RequestContext } from "@nest-boot/request-context";

import { ConnectionBuilder, getConnectionMetadata } from "../../src/index.js";
import { Comment, Connection, schema } from "../comment.fixture.js";
import { fixtureId } from "../fixture-id.js";

it("returns the same local day for search and filter pages and counts", async () => {
  const queries: string[] = [];
  const orm = await MikroORM.init({
    driver: PgliteDriver,
    dbName: "memory://",
    entities: [schema],
    debug: true,
    logger: (line) => {
      if (/select .*from "comment"/i.test(line)) {
        queries.push(line);
      }
    },
  });
  try {
    await orm.schema.create();
    const em = orm.em.fork();
    const start = Date.parse("2026-03-08T00:00:00+08:00");
    const add = (id: number, ms: number, parent: Comment | null = null) =>
      em.create(Comment, {
        id: fixtureId(id),
        body: String(id),
        visible: true,
        parent,
        original: null,
        createdAt: new Date(start + ms),
      });
    const before = add(1, -1);
    const after = add(4, 86_400_000);
    add(2, 0, before);
    add(3, 86_399_999, after);
    await em.flush();
    // BaseEntity uses milliseconds. Exercise the last microsecond of a higher-precision column.
    await em.execute(
      'alter table "comment" alter column "created_at" type timestamptz(6)',
    );
    await em.execute(
      `update "comment" set created_at = '2026-03-08T23:59:59.999999+08:00' where id = ?`,
      [fixtureId(3)],
    );
    const { filterQuerySchema } = getConnectionMetadata(Connection);
    const read = (timezone: string, expected: number[]) =>
      RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, orm.em.fork());
          RequestContext.set(REQUEST, {
            headers: { "x-timezone": timezone },
          });
          for (const args of [
            { query: "created_at:2026-03-08" },
            { filter: filterQuerySchema.parse({ created_at: "2026-03-08" }) },
          ]) {
            const page = await Connection.find({ ...args, first: 5 });
            expect(page.edges.map(({ node }) => node.id)).toEqual(
              expected.map(fixtureId),
            );
            expect((await Connection.count(args)).count).toBe(expected.length);
          }
        },
        { type: "http" },
      );
    await Promise.all([
      read("Asia/Shanghai", [3, 2]),
      read("+08:00", [3, 2]),
      read("-03:30", [4, 3]),
      read("America/St_Johns", [4, 3]),
    ]);
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, orm.em.fork());
        RequestContext.set(REQUEST, {
          headers: { "x-timezone": "Asia/Shanghai" },
        });
        // The callback chooses its own target, with no matching direct field registered.
        const { Connection: Events, Filter } = new ConnectionBuilder(Comment)
          .addField({
            field: "when",
            type: "datetime",
            replacement: ({ operator, value }) => ({
              createdAt: { [operator]: value },
            }),
          })
          .build();
        for (const [query, when, expected] of [
          ["when:2026-03-08", "2026-03-08", 2],
          ["when:2026-04", { $between: ["2026-04-01", "2026-04-30"] }, 0],
          ['when:"2026-03-08T00:00:00"', "2026-03-08T00:00:00", 1],
          ["when:>=-100y", { $gte: "-100y" }, 4],
        ] as const) {
          const filter = Filter.coerceInputValue({ when });
          const [page, total] = await Promise.all([
            Events.find({ first: 5, query }),
            Events.count({ filter }),
          ]);
          expect(page.edges).toHaveLength(expected);
          expect(total.count).toBe(expected);
        }
        const day = "2026-03-08";
        queries.length = 0;
        const results = await Promise.all(
          [before, after].map(async (parent) => {
            const args =
              parent === before
                ? { query: "created_at:" + day }
                : { filter: filterQuerySchema.parse({ created_at: day }) };
            const [page, count] = await Promise.all([
              Connection.findByParent(parent, "responses", {
                ...args,
                first: 5,
              }),
              Connection.countByParent(parent, "responses", args),
            ]);
            return [page.edges.map(({ node }) => node.id), count.count];
          }),
        );
        expect(results).toEqual([
          [[fixtureId(2)], 1],
          [[fixtureId(3)], 1],
        ]);
        expect(queries).toHaveLength(2);
        for (const sql of queries) {
          expect(sql).toMatch(/join lateral/i);
        }
        for (const [timestamp, id] of [
          ["2026-03-08T00:00:00", 2],
          ["2026-03-07T16:00:00Z", 2],
          ["2026-03-08T01:00:00+09:00", 2],
          ["2026-03-08T23:59:59.999999", 3],
        ] as const) {
          for (const args of [
            { query: `created_at:"${timestamp}"` },
            { filter: filterQuerySchema.parse({ created_at: timestamp }) },
          ]) {
            expect((await Connection.count(args)).count).toBe(1);
            const page = await Connection.find({ ...args, first: 5 });
            expect(page.edges.map((edge) => edge.node.id)).toEqual([
              fixtureId(id),
            ]);
          }
        }
      },
      { type: "http" },
    );
  } finally {
    await orm.close(true);
  }
});
