import {
  Collection,
  EntityManager,
  EntitySchema,
  MikroORM,
  type Ref,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity } from "@nest-boot/database";
import { REQUEST, RequestContext } from "@nest-boot/request-context";

import { ConnectionBuilder } from "../../src/index.js";

class Task extends BaseEntity {
  parent!: Ref<Task> | null;
  children = new Collection<Task>(this);
  due!: string;
}

const schema = new EntitySchema({
  class: Task,
  extends: BaseEntity,
  properties: {
    parent: { kind: "m:1", entity: () => Task, ref: true, nullable: true },
    children: { kind: "1:m", entity: () => Task, mappedBy: "parent" },
    due: { type: "date" },
  },
});
const { Connection, Filter } = new ConnectionBuilder(Task)
  .addField({ field: "due", type: "date" })
  .addField({ field: "created_at", type: "datetime", replacement: "createdAt" })
  .build();

it("batches relative searches and filters against the same database clock", async () => {
  const queries: string[] = [];
  const orm = await MikroORM.init({
    driver: PgliteDriver,
    dbName: "memory://",
    entities: [schema],
    debug: true,
    logger: (line) => {
      if (/select .*from "task"/i.test(line)) {
        queries.push(line);
      }
    },
  });
  try {
    await orm.schema.create();
    await RequestContext.run(
      async () => {
        await orm.em.fork().transactional(async (em) => {
          RequestContext.set(EntityManager, em);
          const [{ ms }] = await em.execute<{ ms: string }[]>(
            "select floor(extract(epoch from now())*1000) as ms",
          );
          const now = Number(ms);
          // Pick a fixed offset whose local calendar day differs from UTC.
          const offset = new Date(now).getUTCHours() < 12 ? 840 : -840;
          RequestContext.set(REQUEST, {
            headers: { "x-timezone-offset": String(offset) },
          });
          const localDay = (days: number) =>
            new Date(now - offset * 60000 + days * 86400000)
              .toISOString()
              .slice(0, 10);
          const parents = [1, 2].map(() =>
            em.create(Task, { parent: null, due: localDay(0) }),
          );
          for (const parent of parents) {
            for (const delta of [-1000, 1000]) {
              em.create(Task, {
                parent,
                due: localDay(delta < 0 ? -2 : -1),
                createdAt: new Date(now - 7 * 86400000 + delta),
              });
            }
          }
          await em.flush();
          for (const [field, relative] of [
            ["due", "-1d"],
            ["created_at", "-7d"],
          ] as const) {
            queries.length = 0;
            const results = await Promise.all(
              parents.map(async (parent, i) => {
                const args =
                  i === 0
                    ? { query: field + ":>=" + relative }
                    : {
                        filter: Filter.coerceInputValue({
                          [field]: { $gte: relative },
                        }),
                      };
                const [page, count] = await Promise.all([
                  Connection.findByParent(parent, "children", {
                    first: 5,
                    ...args,
                  }),
                  Connection.countByParent(parent, "children", args),
                ]);
                return [page.edges.map((edge) => edge.node.due), count.count];
              }),
            );
            expect(results).toEqual(parents.map(() => [[localDay(-1)], 1]));
            expect(queries).toHaveLength(2);
            for (const query of queries) {
              expect(query).toMatch(/join lateral.*now\(\)/i);
            }
          }
          const since = (value: string) =>
            Connection.countByParent(parents[0], "children", {
              query: `created_at:>=${value}`,
            });
          const counts = await Promise.all(["-1m", "-1w", "-1M"].map(since));
          expect(counts.map((result) => result.count)).toEqual([0, 1, 2]);

          const count = (value: unknown) =>
            Connection.countByParent(parents[0], "children", {
              filter: Filter.coerceInputValue({ due: value }),
            });
          expect((await count({ $between: ["-2d", "-1d"] })).count).toBe(2);
          expect((await count({ $in: ["-1d", localDay(1)] })).count).toBe(1);
          const different = await Promise.all([count("-2d"), count("+2d")]);
          expect(different.map((result) => result.count)).toEqual([1, 0]);
        });
      },
      { type: "test" },
    );
  } finally {
    await orm.close(true);
  }
});
